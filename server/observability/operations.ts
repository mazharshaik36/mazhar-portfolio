import {
  careerAiDailyLimit,
  careerTelegramDailyLimit,
  monitorInterval,
} from '../../shared/operations.ts';
import type {
  BudgetRow,
  MonitorExecution,
  MonitorHistory,
  SchedulerStatus,
} from '../../shared/operations.ts';
import type { ExternalCheck } from '../../shared/observability.ts';
import type { ObserveConfig } from './config.ts';

export function monitorExecution(headers: Headers): MonitorExecution | null {
  const provider = headers.get('x-portfolio-monitor-provider');
  const event = headers.get('x-portfolio-monitor-trigger');
  const id = headers.get('x-portfolio-monitor-run');
  if (
    provider === 'github' &&
    id &&
    /^\d{1,16}\.\d{1,5}$/.test(id) &&
    (event === 'schedule' || event === 'manual')
  )
    return { provider, event, id };
  if (
    provider === 'cloudflare' &&
    id &&
    /^\d{13}$/.test(id) &&
    (event === 'schedule' || event === 'manual')
  )
    return { provider, event, id };
  if ((!provider || provider === 'local') && !id && event !== 'schedule')
    return { provider: 'local', event: 'manual', id: null };
  // A 4.0 runner can submit genuine observations without a durable run identifier.
  return null;
}

export function schedulerStatus(
  config: ObserveConfig,
  history: MonitorHistory | undefined,
  career: boolean | null | undefined,
  checks: ExternalCheck[],
  now: number
): SchedulerStatus {
  const slot = Math.floor(now / monitorInterval);
  const complete = new Map<number, Set<string>>();
  for (const check of checks) {
    const key = Math.floor(check.at / monitorInterval);
    if (key < slot - 3 || key >= slot) continue;
    const targets = complete.get(key) ?? new Set();
    targets.add(check.target);
    complete.set(key, targets);
  }
  const scheduled = history?.scheduled?.provider === config.scheduler ? history.scheduled : null;
  const bothRecent = ['frontend', 'public-health'].every((target) =>
    checks.some((check) => check.target === target && check.at >= now - 3 * monitorInterval)
  );
  return {
    provider: config.scheduler,
    configuration: config.checksSecret ? 'Configured' : 'Unavailable',
    freshness: bothRecent ? 'Recent observations' : 'Unknown',
    cadenceMinutes: monitorInterval / 60_000,
    scheduled,
    manual: history?.lastManualSuccess ?? null,
    evaluatedAt: history?.evaluatedAt ?? null,
    lastSuccess: checks.reduce<number | null>(
      (latest, check) => (check.ok ? Math.max(latest ?? 0, check.at) : latest),
      history?.lastSuccess ?? null
    ),
    expectedSlots: 3,
    missingSlots: 3 - [...complete.values()].filter((targets) => targets.size === 2).length,
    career:
      career == null
        ? 'Unknown'
        : !career
          ? 'Disabled'
          : config.telegram
            ? 'Configured'
            : 'Unavailable',
  };
}

export function budgetStatus(used: number, allowance: number): BudgetRow['status'] {
  const percentage = used / allowance;
  if (percentage >= 0.95) return 'Critical';
  if (percentage >= 0.85) return 'High usage';
  if (percentage >= 0.7) return 'Warning';
  return 'Within limit';
}

export function resourceBudget(input: {
  requests: number;
  redis: number;
  gemini: number;
  meanMs: number | null;
  geminiHits: number;
  quotaFailures: number;
  careerAiUsed: number;
  opTelegramAttempts: number;
  checks: number;
  careerEnabled?: boolean | null;
  careerAttempts: number | null;
  careerProcessingAt: number | null;
}): BudgetRow[] {
  const format = (value: number) => new Intl.NumberFormat('en-IN').format(value);
  const used = Math.max(0, Math.min(input.careerAiUsed, careerAiDailyLimit));
  return [
    {
      resource: 'Redis transport',
      type: 'Measured',
      usage: format(input.redis) + ' observed calls',
      allowance: '500,000 commands per month',
      note: 'Observed calls include batches and omit uninstrumented paths. Provider commands and bytes are Unknown.',
    },
    {
      resource: 'Redis operation costs',
      type: 'Estimated',
      usage: '94/report · 5/Career Overview',
      allowance: '250 MB storage · 10 GB monthly bandwidth',
      note: 'Isolated cold-report and Career Overview client commands include the session lookup. Estimated career storage ceiling is about 25 MB before Redis overhead.',
    },
    {
      resource: 'Vercel Functions',
      type: 'Measured',
      usage:
        format(input.requests) +
        ' requests' +
        (input.meanMs == null ? '' : ' · ' + format(Math.round(input.meanMs)) + ' ms mean'),
      allowance: 'Hobby · 1,000,000 monthly invocations',
      note: 'Instrumented request wall time only. Account-wide invocations and billed CPU time are Unknown.',
    },
    {
      resource: 'Gemini activity',
      type: 'Measured',
      usage:
        format(input.gemini) +
        ' calls · ' +
        format(input.quotaFailures) +
        ' quota failures · ' +
        format(input.geminiHits) +
        ' Career cache hits',
      allowance: 'Provider quota Unknown',
      note: 'Existing application telemetry over the selected range. Career cache counts start with 4.1.',
    },
    {
      resource: 'Career Gemini budget',
      type: 'Measured',
      usage: used + ' reserved slots',
      allowance: careerAiDailyLimit + ' per 24-hour app window',
      remaining: careerAiDailyLimit - used,
      status: budgetStatus(used, careerAiDailyLimit),
      note: 'A shared quota refusal can consume an app reservation. Existing application safeguards serve a fallback when the budget is exhausted.',
    },
    {
      resource: 'Telegram delivery',
      type: 'Measured',
      usage:
        format(input.opTelegramAttempts) +
        ' retained incident attempts' +
        (input.careerAttempts === null
          ? ''
          : ' · ' + format(input.careerAttempts) + ' recent Career attempts'),
      allowance: 'Career · up to ' + careerTelegramDailyLimit + ' attempts per local day',
      note:
        'Incident totals use retained delivery history. Career processing is ' +
        (input.careerEnabled == null
          ? 'Unverified'
          : input.careerEnabled
            ? 'opted in'
            : 'Disabled') +
        '. Career delivery counts cover the recent queue window. Provider-wide usage is Unknown.',
    },
    {
      resource: 'Career worker',
      type: input.careerEnabled == null ? 'Unknown' : 'Measured',
      usage:
        input.careerProcessingAt === null ? 'No processing timestamp' : 'Last process recorded',
      allowance: 'No extra scheduled invocation',
      note: 'After eligibility initialization, a disabled Career queue adds zero standalone commands.',
    },
    {
      resource: 'Monitor coverage',
      type: 'Measured',
      usage: format(input.checks) + ' observations',
      allowance: '2 probes every 5 minutes when delivered',
      note: 'Observed probes are stored by target and time slot. The 31-day schedule projects 8,928 runner events.',
    },
  ];
}
