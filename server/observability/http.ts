import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { activityPageSizes, dayMs, formatIst } from '../../shared/analytics.ts';
import { endpoints, errorNames, methods, resolutionNotes } from '../../shared/observability.ts';
import type { AlertReport, ErrorCategory, UsageReport } from '../../shared/observability.ts';
import { paginate } from '../analytics/intelligence.ts';
import { readBody } from '../analytics/input.ts';
import { csvCell } from '../analytics/report.ts';
import type { MonitorReceipt } from '../../shared/operations.ts';
import { monitorExecution, resourceBudget, schedulerStatus } from './operations.ts';
import { checkInterval, hourMs } from './config.ts';
import type { ObserveConfig } from './config.ts';
import {
  deliverAlerts,
  evaluateIncidents,
  incidentAction,
  isOpen,
  queueTest,
} from './incidents.ts';
import {
  dependencyStats,
  deploymentsReport,
  errorGroups,
  filteredTraces,
  flatten,
  healthReport,
  period,
  reportingWindow,
} from './report.ts';
import type { ObserveStore } from './store.ts';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  Vary: 'Cookie',
};
const reply = (data: object, status = 200) => Response.json(data, { status, headers });
const error = (message: string, status: number) => reply({ error: message }, status);
const categories = Object.keys(errorNames) as ErrorCategory[];
const querySchema = z.object({
  view: z
    .enum([
      'report',
      'errors',
      'traces',
      'trace',
      'incidents',
      'deployments',
      'resources',
      'alerting',
      'errors-export',
    ])
    .default('report'),
  days: z.enum(['1', '7', '30', '90']).default('1').transform(Number),
  endpoint: z.enum(endpoints).optional(),
  method: z.enum(methods).optional(),
  status: z.enum(['2', '3', '4', '5']).optional(),
  category: z.enum(categories).optional(),
  search: z.string().max(50).trim().toLowerCase().optional(),
  sort: z.enum(['recent', 'frequency']).default('recent'),
  state: z.enum(['open', 'acknowledged', 'resolved', 'recovered']).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,7}$/)
    .default('1')
    .transform(Number),
  pageSize: z
    .string()
    .regex(/^[1-9]\d{0,7}$/)
    .default('10')
    .transform((value) => Math.min(Number(value), activityPageSizes.at(-1)!)),
  id: z.uuidv4().optional(),
  at: z
    .string()
    .regex(/^\d{13}$/)
    .transform(Number)
    .optional(),
  asOf: z
    .string()
    .regex(/^\d{13}$/)
    .transform(Number)
    .optional(),
});
const writeSchema = z.discriminatedUnion('operation', [
  z.strictObject({
    operation: z.literal('incident'),
    id: z.uuidv4(),
    state: z.enum(['acknowledge', 'resolve']),
    note: z.enum(resolutionNotes).optional(),
  }),
  z.strictObject({
    operation: z.literal('error'),
    id: z.string().regex(/^[a-f0-9]{24}$/),
    state: z.enum(['acknowledged', 'resolved']),
  }),
  z.strictObject({
    operation: z.literal('settings'),
    minimumSeverity: z.enum(['warning', 'critical']),
    cooldownMinutes: z.number().int().min(5).max(1440),
  }),
  z.strictObject({ operation: z.literal('telegram-test') }),
]);
const checksSchema = z.strictObject({
  checks: z
    .array(
      z.strictObject({
        target: z.enum(['frontend', 'public-health']),
        at: z.number().int().positive().max(9e12),
        ok: z.boolean(),
        duration: z.number().int().min(0).max(20_000),
      })
    )
    .min(1)
    .max(24),
});

async function boundedJson(request: Request, limit: number) {
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return;
  const raw = await readBody(request, limit).catch(() => undefined);
  if (raw !== undefined) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return undefined;
    }
  }
}

function traceCsv(groups: ReturnType<typeof errorGroups>) {
  return [
    [
      'Category',
      'Service',
      'Endpoint',
      'Operation',
      'Occurrences',
      'First observed IST',
      'Last observed IST',
      'Severity',
      'Status',
      'Trace ID',
      'Deployment',
    ],
    ...groups.map((item) => [
      errorNames[item.category],
      item.service,
      item.endpoint,
      item.operation,
      item.count,
      formatIst(item.first),
      formatIst(item.last),
      item.severity,
      item.state,
      item.trace?.id,
      item.deployment ?? undefined,
    ]),
  ]
    .map((columns) => columns.map(csvCell).join(',') + '\r\n')
    .join('');
}

export function adminHealth(config: ObserveConfig, connect: (signal: AbortSignal) => ObserveStore) {
  return async (request: Request, action: 'health' | 'health-write', now: number) => {
    try {
      const store = connect(AbortSignal.any([request.signal, AbortSignal.timeout(17_000)]));
      if (action === 'health-write') {
        const parsed = writeSchema.safeParse(await boundedJson(request, 2048));
        if (!parsed.success) return error('Invalid System Health action.', 400);
        const data = parsed.data;
        if (
          data.operation === 'telegram-test' &&
          (!config.telegram || !config.alertsEnabled || !config.checksSecret)
        )
          return error('Telegram delivery and the monitor schedule must be configured first.', 409);
        if (data.operation === 'error') {
          const current = await store.state(now);
          const rows = flatten(await store.buckets(now - config.metricDays * dayMs, now + 1));
          if (!errorGroups(rows, current).some((item) => item.id === data.id))
            return error('Error group not found.', 404);
        }
        const updated = await store.edit(now, (state) => {
          switch (data.operation) {
            case 'incident':
              return incidentAction(state, data.id, data.state, now, data.note);
            case 'error':
              state.errors[data.id] = { state: data.state, at: now };
              return true;
            case 'settings':
              state.settings = {
                minimumSeverity: data.minimumSeverity,
                cooldownMinutes: data.cooldownMinutes,
              };
              return true;
            case 'telegram-test':
              return queueTest(state, now);
          }
        });
        return updated
          ? reply({ ok: true })
          : error(
              'This action is already recorded or unavailable.',
              data.operation === 'telegram-test' ? 429 : 409
            );
      }

      const raw = new URL(request.url).searchParams;
      const parsed = querySchema.safeParse(Object.fromEntries(raw));
      if (!parsed.success) return error('Invalid System Health filters.', 400);
      const query = parsed.data;
      const { page, pageSize, days, view, search, sort } = query;
      const snapshot = query.asOf ?? now;
      if (snapshot > now || snapshot < now - dayMs)
        return error('Refresh to use a current snapshot.', 400);
      const retainedDays = view === 'incidents' ? config.incidentDays : config.metricDays;
      const { start, end } = reportingWindow(snapshot, days, retainedDays);
      const traceStart = Math.max(start, now - config.traceDays * dayMs);
      switch (view) {
        case 'report':
          return reply(await healthReport(store, config, now, days, query));
        case 'deployments':
          return reply(await deploymentsReport(store, now));
        case 'traces': {
          const records = filteredTraces(
            await store.traces(traceStart, snapshot + 1),
            query,
            search
          );
          return reply(paginate(records, page, pageSize, snapshot));
        }
        case 'trace': {
          if (!query.id || !query.at || query.at < now - config.traceDays * dayMs || query.at > now)
            return error('Trace not found.', 404);
          const spans = await store.trace(query.id, query.at);
          return spans ? reply({ spans }) : error('This trace has expired or was evicted.', 404);
        }
        case 'errors':
        case 'errors-export': {
          const [state, buckets] = await Promise.all([store.state(now), store.buckets(start, end)]);
          const groups = errorGroups(flatten(buckets), state).filter(
            (item) =>
              (!query.endpoint || item.endpoint === query.endpoint) &&
              (!query.category || item.category === query.category) &&
              (!query.state || item.state === query.state) &&
              (!search ||
                [
                  item.id,
                  item.service,
                  item.endpoint,
                  item.category,
                  errorNames[item.category].toLowerCase(),
                ].some((value) => value.includes(search)))
          );
          if (sort === 'frequency')
            groups.sort((a, b) => b.count - a.count || b.last - a.last || a.id.localeCompare(b.id));
          if (view === 'errors-export')
            return new Response(traceCsv(groups), {
              headers: {
                ...headers,
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': 'attachment; filename="portfolio-operational-errors.csv"',
              },
            });
          const cutoff = Math.floor(now / hourMs) * hourMs;
          const byHour = buckets
            .map((bucket) => ({
              at: bucket.at,
              count: errorGroups(flatten([bucket]), state)
                .filter(
                  (item) =>
                    (!query.endpoint || item.endpoint === query.endpoint) &&
                    (!query.category || item.category === query.category)
                )
                .reduce((sum, group) => sum + group.count, 0),
            }))
            .filter(({ at }) => at < cutoff)
            .slice(-72);
          return reply({ ...paginate(groups, page, pageSize, snapshot), trend: byHour });
        }
        case 'incidents': {
          const { incidents } = await store.state(now);
          const records = incidents
            .filter((item) => item.openedAt <= snapshot && (item.openedAt >= start || isOpen(item)))
            .filter((item) => !query.state || item.status === query.state)
            .sort((a, b) => b.openedAt - a.openedAt || a.id.localeCompare(b.id));
          return reply({
            ...paginate(records, page, pageSize, snapshot),
            active: records.filter(isOpen).length,
            critical: records.filter((item) => item.severity === 'critical').length,
            acknowledged: records
              .filter((item) => item.acknowledgedAt !== undefined)
              .map((item) => item.acknowledgedAt! - item.openedAt),
            recovered: records
              .filter((item) => item.recoveredAt !== undefined)
              .map((item) => item.recoveredAt! - item.openedAt),
          });
        }
        case 'resources': {
          const [buckets, traces, checks, state, aiUsed] = await Promise.all([
            store.buckets(start, end),
            store.traces(traceStart, now + 1),
            store.checks(start, now + 1),
            store.state(now),
            store.careerAiUsed(),
          ]);
          const rows = flatten(buckets);
          const dependency = dependencyStats(rows).filter(
            (item) => item.operation !== 'cache-lookup' && item.operation !== 'career-cache-lookup'
          );
          const metrics = period(rows, start, now);
          const gemini = dependency.filter((item) => item.service === 'gemini');
          const tokens = (name: 'inputTokens' | 'outputTokens') =>
            gemini.some((item) => item[name] !== null)
              ? gemini.reduce((sum, item) => sum + (item[name] ?? 0), 0)
              : null;
          const careerDelivery = state.careerEnabled ? await store.careerDeliveryUsage(now) : null;
          const result: UsageReport = {
            updatedAt: now,
            requests: metrics.duration.count,
            redis: dependency
              .filter((item) => item.service === 'redis')
              .reduce((sum, item) => sum + item.duration.count, 0),
            gemini: gemini.reduce((sum, item) => sum + item.duration.count, 0),
            tokensIn: tokens('inputTokens'),
            tokensOut: tokens('outputTokens'),
            metricsBuckets: buckets.length,
            traceRecords: traces.length,
            checks: checks.length,
            traceDays: config.traceDays,
            metricDays: config.metricDays,
            scheduler: schedulerStatus(config, state.monitor, state.careerEnabled, checks, now),
            careerProcessingAt: careerDelivery?.processingAt ?? null,
            budget: resourceBudget({
              requests: metrics.duration.count,
              redis: dependency
                .filter((item) => item.service === 'redis')
                .reduce((sum, item) => sum + item.duration.count, 0),
              gemini: gemini.reduce((sum, item) => sum + item.duration.count, 0),
              meanMs: metrics.duration.average,
              geminiHits: rows.reduce(
                (sum, [key, cell]) =>
                  sum +
                  (key.startsWith('d|analytics-admin|redis|career-cache-lookup|') &&
                  key.endsWith('|hit')
                    ? cell.count
                    : 0),
                0
              ),
              quotaFailures: rows.reduce((sum, [key, cell]) => {
                const [type, , service, , , error] = key.split('|');
                return (
                  sum + (type === 'd' && service === 'gemini' && error === 'quota' ? cell.count : 0)
                );
              }, 0),
              careerAiUsed: aiUsed,
              opTelegramAttempts: state.alerts.reduce((sum, alert) => sum + alert.attempts, 0),
              checks: checks.length,
              careerEnabled: state.careerEnabled,
              careerAttempts: careerDelivery?.attempts ?? null,
              careerProcessingAt: careerDelivery?.processingAt ?? null,
            }),
          };
          return reply(result);
        }
        case 'alerting': {
          const { settings, alerts, monitor, careerEnabled } = await store.state(now);
          const records = alerts
            .filter((item) => item.at <= snapshot)
            .map((item) => {
              const alert = { ...item };
              delete alert.lease;
              return alert;
            })
            .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
          const scheduler = schedulerStatus(config, monitor, careerEnabled, [], now);
          const result: AlertReport = {
            updatedAt: now,
            configured: Boolean(config.telegram),
            enabled: Boolean(config.telegram && config.alertsEnabled),
            schedulerConfigured: Boolean(config.checksSecret),
            scheduler: {
              provider: scheduler.provider,
              scheduled: scheduler.scheduled,
              career: scheduler.career,
            },
            settings,
            lastDelivered: records.reduce<number | null>(
              (last, item) => (item.deliveredAt ? Math.max(last ?? 0, item.deliveredAt) : last),
              null
            ),
            ...paginate(records, page, pageSize, snapshot),
          };
          return reply(result);
        }
      }
    } catch {
      return error('System Health data is temporarily unavailable.', 503);
    }
  };
}

function authorized(request: Request, secret: string | undefined) {
  const credential = request.headers.get('authorization')?.match(/^Bearer ([a-f\d]{64})$/i)?.[1];
  if (!secret || !credential) return false;
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(credential), hash(secret));
}

export function publicHealth(
  config: ObserveConfig,
  connect: (signal: AbortSignal) => ObserveStore,
  clock = Date.now,
  afterReport?: (trigger: 'schedule' | 'manual', now: number, eligibility: boolean | null) => void
) {
  return async (request: Request) => {
    const action = new URL(request.url).searchParams.get('action');
    if (!action && (request.method === 'GET' || request.method === 'HEAD')) {
      return request.method === 'HEAD' ? new Response(null, { headers }) : reply({ status: 'ok' });
    }
    if (action !== 'report') return error('Not found.', 404);
    if (request.method !== 'POST') return error('Method not allowed.', 405);
    if (!authorized(request, config.checksSecret)) return error('Authentication required.', 401);
    const data = checksSchema.safeParse(await boundedJson(request, 8192));
    const now = clock();
    if (
      !data.success ||
      data.data.checks.some((item) => item.at > now + 5000 || item.at < now - 2 * dayMs)
    )
      return error('Invalid monitor report.', 400);
    const execution = monitorExecution(request.headers);
    const declaredSchedule = request.headers.get('x-portfolio-monitor-trigger') === 'schedule';
    if (declaredSchedule && (execution?.provider ?? 'github') !== config.scheduler)
      return error('This scheduler is inactive.', 409);
    try {
      const store = connect(AbortSignal.any([request.signal, AbortSignal.timeout(18_000)]));
      const recorded = await store.checkBatch(
        data.data.checks,
        declaredSchedule && config.scheduler === 'cloudflare'
      );
      if (!recorded) return error('A fallback monitor report is already in progress.', 409);
      const newest = Math.max(...recorded.map(({ check }) => check.at));
      const slot = Math.floor(newest / checkInterval);
      const paired = recorded.filter(({ check }) => Math.floor(check.at / checkInterval) === slot);
      const complete = new Set(paired.map(({ check }) => check.target)).size === 2;
      const fresh = newest >= now - checkInterval;
      const receipt: MonitorReceipt | undefined =
        execution && complete && fresh
          ? {
              ...execution,
              slot,
              evaluatedAt: now,
              observedAt: newest,
              checks: 2,
              healthy: paired.every(({ check }) => check.ok),
            }
          : undefined;
      const evaluated = await evaluateIncidents(store, config, now, receipt);
      if (evaluated.alertsDue) await deliverAlerts(store, config, now);
      if (receipt && !evaluated.duplicate && evaluated.careerEnabled !== false)
        afterReport?.(receipt.event, now, evaluated.careerEnabled);
      return reply({
        accepted: true,
        inserted: recorded.filter((item) => item.inserted).length,
        ...(receipt && {
          receipt,
          duplicate: evaluated.duplicate,
          evaluationRevision: evaluated.revision,
        }),
      });
    } catch {
      return error('Monitor report temporarily unavailable.', 503);
    }
  };
}
