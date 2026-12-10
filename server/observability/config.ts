import { monitorInterval } from '../../shared/operations.ts';
import type { SchedulerProvider } from '../../shared/operations.ts';
import type { AlertSettings, Deployment } from '../../shared/observability.ts';

const number = (value: string | undefined, fallback: number, min: number, max: number) => {
  const parsed = value && Number(value);
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
};
const integer = (value: string | undefined, fallback: number, min: number, max: number) =>
  Math.floor(number(value, fallback, min, max));
export const hourMs = 3_600_000;
export const checkInterval = monitorInterval;
export const maxSpans = 64;
export const tracesPerDay = 80;

export function observabilityConfig(env: NodeJS.ProcessEnv = process.env) {
  const token = env.TELEGRAM_BOT_TOKEN ?? '';
  const chat = env.TELEGRAM_CHAT_ID ?? '';
  return {
    enabled:
      env.VERCEL_ENV === 'production' &&
      env.OBSERVABILITY_ENABLED !== 'false' &&
      Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
    scheduler: (env.OBSERVABILITY_SCHEDULER_PROVIDER === 'cloudflare'
      ? 'cloudflare'
      : 'github') as SchedulerProvider,
    checksSecret: (env.OBSERVABILITY_MONITOR_SECRET ?? '').match(/^[a-f\d]{64}$/i)?.[0],
    sample: number(env.OBSERVABILITY_TRACE_SAMPLE, 0.1, 0, 1),
    traceDays: integer(env.OBSERVABILITY_TRACE_DAYS, 7, 1, 14),
    metricDays: integer(env.OBSERVABILITY_METRIC_DAYS, 30, 7, 30),
    incidentDays: integer(env.OBSERVABILITY_INCIDENT_DAYS, 90, 7, 90),
    alertDays: integer(env.OBSERVABILITY_ALERT_DAYS, 30, 7, 30),
    minRequests: integer(env.OBSERVABILITY_MIN_REQUESTS, 20, 5, 500),
    apiErrorRate: number(env.OBSERVABILITY_API_ERROR_RATE, 0.05, 0.01, 1),
    redisErrorRate: number(env.OBSERVABILITY_REDIS_ERROR_RATE, 0.1, 0.01, 1),
    geminiQuotaCount: integer(env.OBSERVABILITY_GEMINI_QUOTA_COUNT, 3, 1, 100),
    objective: {
      checkedAvailability: number(env.OBSERVABILITY_FRONTEND_SLO, 0.999, 0.5, 0.99999),
      apiSuccess: number(env.OBSERVABILITY_API_SLO, 0.995, 0.5, 0.99999),
      nonAiP95: integer(env.OBSERVABILITY_NON_AI_P95_MS, 500, 25, 60_000),
      aiP95: integer(env.OBSERVABILITY_AI_P95_MS, 5000, 250, 60_000),
    },
    telegram:
      /^[0-9]{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token) && /^-?\d{4,20}$/.test(chat)
        ? { token, chat }
        : null,
    alertsEnabled: env.OBSERVABILITY_ALERTS_ENABLED === 'true',
    defaults: {
      minimumSeverity: 'warning',
      cooldownMinutes: integer(env.OBSERVABILITY_ALERT_COOLDOWN, 30, 5, 1440),
    } as AlertSettings,
    configured: {
      redis: Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
      gemini: Boolean(env.GEMINI_API_KEY),
      'portfolio-ai': Boolean(
        env.GEMINI_API_KEY && env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
      ),
      'admin-auth':
        /^[\da-f]{64}$/.test(env.ANALYTICS_SESSION_SECRET ?? '') &&
        Boolean(env.ANALYTICS_ADMIN_PASSWORD_HASH),
    },
  };
}

export type ObserveConfig = ReturnType<typeof observabilityConfig>;

export function deploymentInfo(
  at: number,
  env: NodeJS.ProcessEnv = process.env
): Deployment | null {
  const id = env.VERCEL_DEPLOYMENT_ID?.match(/^dpl_[a-zA-Z0-9]{8,64}$/)?.[0];
  if (!id || env.VERCEL_ENV !== 'production') return null;
  return {
    id,
    commit: env.VERCEL_GIT_COMMIT_SHA?.match(/^[a-f0-9]{40}$/i)?.[0] ?? null,
    branch: env.VERCEL_GIT_COMMIT_REF?.match(/^[a-zA-Z0-9_./-]{1,100}$/)?.[0] ?? null,
    environment: 'production',
    firstObservedAt: at,
    lastObservedAt: at,
  };
}
