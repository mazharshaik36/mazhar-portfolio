import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { Redis } from '@upstash/redis';
import { methods } from '../../shared/observability.ts';
import type {
  Endpoint,
  ErrorCategory,
  Method,
  Operation,
  Outcome,
  Span,
  Trace,
} from '../../shared/observability.ts';
import { maxSpans } from './config.ts';

type Context = {
  id: string;
  started: number;
  at: number;
  spans: Span[];
  next: number;
  error: ErrorCategory;
  fallback: boolean;
};
type Scope = { context: Context; parent: string };
const scope = new AsyncLocalStorage<Scope>();

export function analyticsEndpoint(request: Request): Endpoint | undefined {
  const url = new URL(request.url);
  const action = url.searchParams.get('action');
  if (['health', 'health-write', 'probe', 'policy'].includes(action ?? '')) return;
  if (action === 'track') return 'analytics-ingestion';
  if (action === 'insights') return 'ai-insights';
  if (['campaigns', 'campaign-export', 'campaign-write'].includes(action ?? '')) return 'campaigns';
  if (
    (request.method === 'POST' &&
      (url.pathname.replace(/\/$/, '') === '/admin/analytics' ||
        url.searchParams.get('page') === '1' ||
        action === 'login')) ||
    action === 'logout'
  )
    return 'admin-auth';
  return 'analytics-admin';
}

export function requestClassification(
  status: number,
  error: ErrorCategory = 'none',
  fallback = false
): { outcome: Outcome; error: ErrorCategory } {
  if (error === 'cancelled') return { outcome: 'cancelled', error };
  if (status >= 500 || (error !== 'none' && !fallback && status < 400))
    return { outcome: 'failure', error: error === 'none' ? 'internal' : error };
  if (status >= 400)
    return {
      outcome: 'expected',
      error:
        error !== 'none'
          ? error
          : status === 429
            ? 'limited'
            : status === 401 || status === 403
              ? 'unauthorized'
              : 'invalid',
    };
  return { outcome: fallback ? 'degraded' : 'success', error };
}

export function providerError(cause: unknown, status?: number): ErrorCategory {
  if (status === 429) return 'quota';
  if (status === 408 || status === 504) return 'timeout';
  if (status === 401 || status === 403) return 'configuration';
  if (status !== undefined) return 'upstream';
  if (cause instanceof Error) {
    if (cause.name === 'TimeoutError' || /timed out|timeout/i.test(cause.message)) return 'timeout';
    if (cause.name === 'AbortError') return 'cancelled';
    if (/\b429\b|quota|rate limit|max requests/i.test(cause.message)) return 'quota';
    if (cause.name === 'ZodError' || cause.name === 'SyntaxError') return 'invalid_response';
    if (cause instanceof TypeError || /network|socket|connection|fetch failed/i.test(cause.message))
      return 'network';
  }
  return 'upstream';
}

export function currentTraceId() {
  return scope.getStore()?.context.id;
}

export function markRequest(error: ErrorCategory, fallback = false) {
  const context = scope.getStore()?.context;
  if (!context) return;
  if (error !== 'none') context.error = error;
  if (fallback) context.fallback = true;
}

function safeModel(model: string | undefined) {
  return model?.match(/^gemini-[\da-z.-]{1,65}$/i)?.[0];
}

export function beginSpan(operation: Operation, service?: Span['service'], model?: string) {
  const active = scope.getStore();
  if (!active || active.context.next >= maxSpans) return;
  const { context, parent } = active;
  const started = performance.now();
  const span: Span = {
    id: String(++context.next),
    parent,
    operation,
    service,
    offset: Math.max(0, Math.round(started - context.started)),
    duration: 0,
    outcome: 'success',
    error: 'none',
    model: safeModel(model),
  };
  let done = false;
  return {
    run<T>(fn: () => T) {
      return scope.run({ context, parent: span.id }, fn);
    },
    finish(error: ErrorCategory = 'none', cache?: 'hit' | 'miss', tokens?: Span['tokens']) {
      if (done) return;
      done = true;
      span.duration = Math.max(0, Math.round(performance.now() - started));
      span.error = error;
      span.outcome =
        error === 'none'
          ? 'success'
          : error === 'cancelled'
            ? 'cancelled'
            : error === 'quota'
              ? 'degraded'
              : 'failure';
      span.cache = cache;
      span.tokens = tokens;
      context.spans.push(span);
    },
  };
}

export function syncSpan<T>(operation: Operation, fn: () => T): T {
  const span = beginSpan(operation);
  if (!span) return fn();
  try {
    const value = span.run(fn);
    span.finish();
    return value;
  } catch (error) {
    span.finish(operation === 'request-validation' ? 'invalid' : 'internal');
    throw error;
  }
}

export async function operationSpan<T>(operation: Operation, fn: () => Promise<T>) {
  const span = beginSpan(operation);
  if (!span) return fn();
  try {
    const result = await span.run(fn);
    span.finish();
    return result;
  } catch (error) {
    span.finish(providerError(error));
    throw error;
  }
}

export function cacheSample(
  hit: boolean,
  operation: 'cache-lookup' | 'career-cache-lookup' = 'cache-lookup'
) {
  beginSpan(operation, 'redis')?.finish('none', hit ? 'hit' : 'miss');
}

export function observeRedis(redis: Redis) {
  if (!scope.getStore()) return redis;
  redis.use(async (request, next) => {
    const span = beginSpan(
      Array.isArray(request.body) && Array.isArray(request.body[0])
        ? 'redis-batch'
        : 'redis-command',
      'redis'
    );
    try {
      const result = await next(request);
      const replies = Array.isArray(result) ? result : [result];
      const failure = replies.find((reply) => reply?.error);
      span?.finish(failure?.error ? providerError(new Error(failure.error)) : 'none');
      return result;
    } catch (error) {
      span?.finish(providerError(error));
      throw error;
    }
  });
  return redis;
}

export function usageMetadata(data: unknown, previous?: Span['tokens']): Span['tokens'] {
  if (
    !data ||
    typeof data !== 'object' ||
    !('usageMetadata' in data) ||
    !data.usageMetadata ||
    typeof data.usageMetadata !== 'object'
  )
    return previous;
  const source = data.usageMetadata as Record<string, unknown>;
  const safe = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10_000_000
      ? value
      : undefined;
  const input = safe(source.promptTokenCount) ?? previous?.input;
  const output = safe(source.candidatesTokenCount) ?? previous?.output;
  return input === undefined && output === undefined ? undefined : { input, output };
}

export function chooseTrace(
  outcome: Outcome,
  duration: number,
  sample: number,
  random = Math.random
) {
  return (
    outcome === 'failure' ||
    outcome === 'degraded' ||
    duration >= 1_000 ||
    (outcome === 'success' && random() < sample)
  );
}

type Handler = (request: Request) => Response | Promise<Response>;
type Recorder = {
  sample: number;
  write: (trace: Trace, sampled: boolean) => Promise<void>;
  defer: (pending: Promise<void>) => void;
  deployment: () => string | null;
};

export function instrumentRequest(
  handler: Handler,
  endpointOf: (request: Request) => Endpoint | undefined,
  recorder?: Recorder
) {
  if (!recorder) return handler;
  return async (request: Request) => {
    const endpoint = endpointOf(request);
    if (!endpoint) return handler(request);
    const context: Context = {
      id: randomUUID(),
      at: Date.now(),
      started: performance.now(),
      spans: [],
      next: 0,
      error: 'none',
      fallback: false,
    };
    const root: Scope = { context, parent: context.id };
    const method = methods.find((item) => item === request.method) ?? 'OTHER';
    const complete = (status: number) => {
      const duration = Math.max(0, Math.round(performance.now() - context.started));
      const { outcome, error } = requestClassification(status, context.error, context.fallback);
      const trace: Trace = {
        id: context.id,
        at: context.at,
        endpoint,
        method: method as Method,
        status,
        duration,
        outcome,
        error,
        fallback: context.fallback,
        deployment: recorder.deployment(),
        dependencies: context.spans.filter((span) => span.service && !span.cache).length,
        spans: [...context.spans].sort((first, second) => Number(first.id) - Number(second.id)),
      };
      return recorder.write(trace, chooseTrace(outcome, duration, recorder.sample)).catch(() => {});
    };
    const defer = (promise: Promise<void>) => {
      const safe = promise.catch(() => {});
      try {
        recorder.defer(safe);
      } catch {
        void safe;
      }
    };
    return scope.run(root, async () => {
      try {
        const response = await handler(request);
        const headers = new Headers(response.headers);
        headers.set('X-Request-Id', context.id);
        if (!response.body || !headers.get('content-type')?.includes('application/x-ndjson')) {
          defer(Promise.resolve().then(() => complete(response.status)));
          return new Response(response.body, { status: response.status, headers });
        }
        const reader = response.body.getReader();
        let finish = () => {};
        const finished = new Promise<void>((resolve) => {
          finish = resolve;
        });
        defer(finished.then(() => complete(response.status)));
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            return scope.run(root, async () => {
              try {
                const next = await reader.read();
                if (next.done) {
                  controller.close();
                  finish();
                } else {
                  controller.enqueue(next.value);
                }
              } catch (error) {
                if (context.error === 'none') context.error = providerError(error);
                controller.error(error);
                finish();
              }
            });
          },
          async cancel(reason) {
            context.error = 'cancelled';
            try {
              await reader.cancel(reason);
            } finally {
              finish();
            }
          },
        });
        return new Response(body, { status: response.status, headers });
      } catch (error) {
        context.error = 'internal';
        defer(Promise.resolve().then(() => complete(500)));
        throw error;
      }
    });
  };
}
