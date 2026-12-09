import { createHash } from 'node:crypto';
import { dayMs } from '../../shared/analytics.ts';
import { endpoints, services } from '../../shared/observability.ts';
import type {
  Coverage,
  DependencyStats,
  DeploymentReport,
  Endpoint,
  ErrorCategory,
  ErrorGroup,
  ExternalCheck,
  HealthReport,
  Objective,
  PeriodStats,
  Service,
  ServiceHealth,
  ServiceObservation,
  Stat,
  Status,
  Timeline,
  TraceSummary,
} from '../../shared/observability.ts';
import { checkInterval, deploymentInfo, hourMs } from './config.ts';
import type { ObserveConfig } from './config.ts';
import { histogram } from './store.ts';
import type { Bucket, Cell, ObserveStore, State } from './store.ts';

export const flatten = (buckets: Bucket[]) => buckets.flatMap(({ cells }) => Object.entries(cells));
type Rows = ReturnType<typeof flatten>;
const isAi = (endpoint: string) => endpoint === 'portfolio-ai' || endpoint === 'ai-insights';
const bad = (value: string) => value === 'failure' || value === 'degraded';

export function latency(cells: Cell[]): Stat {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = 0;
  const bins = histogram.map(() => 0).concat(0);
  for (const cell of cells) {
    count += cell.count;
    sum += cell.sum;
    min = Math.min(min, cell.min);
    max = Math.max(max, cell.max);
    for (let index = 0; index < bins.length; index++) bins[index] += cell.bins[index] ?? 0;
  }
  function percentile(value: number, minimum: number) {
    if (count < minimum) return null;
    const rank = Math.ceil(count * value);
    let remaining = rank;
    for (let index = 0; index < bins.length; index++) {
      remaining -= bins[index];
      if (remaining <= 0) return Math.min(max, Math.max(min, histogram[index] ?? max));
    }
    return max;
  }
  return {
    count,
    average: count ? sum / count : null,
    min: count ? min : null,
    max: count ? max : null,
    p50: percentile(0.5, 5),
    p95: percentile(0.95, 20),
    p99: percentile(0.99, 100),
  };
}

export type MetricFilters = {
  endpoint?: Endpoint;
  method?: string;
  status?: string;
  category?: ErrorCategory;
};

export function matching(rows: Rows, filters: MetricFilters): Rows {
  return rows.filter(([key]) => {
    const [kind, endpoint, method, status, , category] = key.split('|');
    return (
      kind === 'r' &&
      (!filters.endpoint || filters.endpoint === endpoint) &&
      (!filters.method || filters.method === method) &&
      (!filters.status || status[0] === filters.status) &&
      (!filters.category || filters.category === category)
    );
  });
}

export function period(rows: Rows, start: number, end: number): PeriodStats {
  const result = {
    success: 0,
    expected: 0,
    degraded: 0,
    failures: 0,
    cancelled: 0,
    client: 0,
    server: 0,
    fallback: 0,
  };
  const counts = new Map([
    ['success', 'success'],
    ['expected', 'expected'],
    ['degraded', 'degraded'],
    ['failure', 'failures'],
    ['cancelled', 'cancelled'],
  ] as const);
  const relevant = matching(rows, {});
  for (const [key, cell] of relevant) {
    const [, , , status, outcome] = key.split('|');
    const field = counts.get(outcome as Parameters<typeof counts.get>[0]);
    if (field) result[field] += cell.count;
    if (status.startsWith('4')) result.client += cell.count;
    if (status.startsWith('5')) result.server += cell.count;
    result.fallback += cell.fallback ?? 0;
  }
  const eligible = result.success + result.degraded + result.failures;
  const duration = latency(relevant.map(([, cell]) => cell));
  const seconds = Math.max(1, (end - start) / 1000);
  return {
    ...result,
    duration,
    availability: eligible ? result.success / eligible : null,
    rpm: (duration.count * 60) / seconds,
    rps: duration.count / seconds,
  };
}

export function dependencyStats(rows: Rows, endpoint?: Endpoint): DependencyStats[] {
  const groups = new Map<string, { entry: DependencyStats; cells: Cell[] }>();
  for (const [key, cell] of rows) {
    const [kind, surface, service, operation, outcome, error, model, cache] = key.split('|');
    if (kind !== 'd' || (endpoint && endpoint !== surface)) continue;
    const group = [surface, service, operation, model].join('|');
    let bucket = groups.get(group);
    if (!bucket) {
      bucket = {
        entry: {
          service: service as DependencyStats['service'],
          endpoint: surface as Endpoint,
          operation: operation as DependencyStats['operation'],
          model: model || null,
          duration: latency([]),
          success: 0,
          failures: 0,
          quota: 0,
          timeout: 0,
          network: 0,
          hits: 0,
          misses: 0,
          inputTokens: null,
          outputTokens: null,
        },
        cells: [],
      };
      groups.set(group, bucket);
    }
    const { entry, cells } = bucket;
    cells.push(cell);
    if (outcome === 'success') entry.success += cell.count;
    if (bad(outcome)) entry.failures += cell.count;
    if (error === 'quota') entry.quota += cell.count;
    if (error === 'timeout') entry.timeout += cell.count;
    if (error === 'network') entry.network += cell.count;
    if (cache === 'hit') entry.hits += cell.count;
    if (cache === 'miss') entry.misses += cell.count;
    if (cell.input !== undefined) entry.inputTokens = (entry.inputTokens ?? 0) + cell.input;
    if (cell.output !== undefined) entry.outputTokens = (entry.outputTokens ?? 0) + cell.output;
  }
  return [...groups.values()].map(({ entry, cells }) => ({ ...entry, duration: latency(cells) }));
}

export function serviceStatus(
  observation: ServiceObservation | undefined,
  at: number,
  configured = true,
  freshness = hourMs
): Status {
  if (!configured) return 'Not configured';
  if (!observation || at - observation.at >= freshness) return 'Unknown';
  if (observation.error === 'configuration') return 'Not configured';
  if (observation.outcome === 'success') return 'Operational';
  if (observation.fails >= 3 && observation.error !== 'quota' && observation.error !== 'limited')
    return 'Unavailable';
  return 'Degraded';
}

export function coverage(
  checks: ExternalCheck[],
  target: ExternalCheck['target'],
  start: number,
  end: number
): Coverage {
  const from = Math.ceil(start / checkInterval);
  const thru = Math.floor(end / checkInterval) - 1;
  const expected = Math.max(0, thru - from + 1);
  const bySlot = new Map<number, boolean>();
  for (const item of checks) {
    const slot = Math.floor(item.at / checkInterval);
    if (item.target === target && slot >= from && slot <= thru && !bySlot.has(slot))
      bySlot.set(slot, item.ok);
  }
  const success = [...bySlot.values()].filter(Boolean).length;
  const observed = bySlot.size;
  return {
    expected,
    success,
    failed: observed - success,
    missing: Math.max(0, expected - observed),
    availability: observed ? success / observed : null,
  };
}

function bars<T>(
  start: number,
  end: number,
  step: number,
  segment: (from: number, to: number) => T
) {
  const rows: T[] = [];
  for (let time = start; time < end; time += step)
    rows.push(segment(time, Math.min(time + step, end)));
  return rows;
}

export function reportingWindow(now: number, days: number, retention: number) {
  const edge = (Math.floor(now / hourMs) + 1) * hourMs;
  return { start: edge - Math.min(days, retention) * dayMs, end: edge };
}

function objective(
  target: number,
  observed: number | null,
  sample: number,
  unit: Objective['unit'],
  valid: boolean,
  failed?: number
): Objective {
  return {
    target,
    observed: valid ? observed : null,
    sample,
    budget: valid && unit !== 'ms' ? (1 - target) * sample : null,
    used: valid && failed !== undefined ? failed : null,
    unit,
  };
}

export async function healthReport(
  store: ObserveStore,
  config: ObserveConfig,
  now: number,
  days: number,
  filters: MetricFilters
): Promise<HealthReport> {
  const { start, end } = reportingWindow(now, days, config.metricDays);
  const previousEnd = start;
  const previousStart = previousEnd - (end - start);
  const compare = previousStart >= end - config.metricDays * dayMs;
  const [buckets, observations, checks, state] = await Promise.all([
    store.buckets(compare ? previousStart : start, end),
    store.observations(),
    store.checks(start, end),
    store.state(now),
  ]);
  const rows = flatten(buckets.filter((bucket) => bucket.at >= start));
  const matched = matching(rows, filters);
  const metrics = period(matched, start, now);
  const before = compare
    ? period(
        matching(flatten(buckets.filter(({ at }) => at < previousEnd)), filters),
        previousStart,
        previousEnd
      )
    : null;
  const previous =
    before &&
    before.duration.count >= config.minRequests &&
    metrics.duration.count >= config.minRequests
      ? before
      : null;
  const active = state.incidents.filter(
    (item) => item.status === 'open' || item.status === 'acknowledged'
  );
  const statuses = new Map<number, number>();
  for (const [key, cell] of matched) {
    const status = Number(key.split('|')[3]);
    statuses.set(status, (statuses.get(status) ?? 0) + cell.count);
  }
  const targets = ['frontend', 'public-health'] as const;
  const checkSummary = targets.map((target) => ({
    service: target,
    totals: coverage(checks, target, start, now),
    timeline: bars(start, now, days === 1 ? hourMs : dayMs, (at, to): Timeline => {
      const { expected, success, failed, missing } = coverage(checks, target, at, to);
      return { at, expected, success, failed, missing };
    }),
    lastSuccess: observations[target]?.successAt ?? null,
  }));
  const status = services.map((service): ServiceHealth => {
    const monitored = service === 'frontend' || service === 'public-health';
    const observation = observations[service];
    const configured = monitored
      ? Boolean(config.checksSecret)
      : config.configured[service] !== false;
    const incidentId = active.find((entry) => entry.service === service)?.id;
    const observedState = serviceStatus(
      observation,
      now,
      configured,
      monitored ? 3 * checkInterval : hourMs
    );
    return {
      service,
      status: incidentId && observedState === 'Operational' ? 'Degraded' : observedState,
      observation: observation ?? null,
      incidentId,
    };
  });
  const all = period(rows, start, now);
  const nonAi = period(
    matching(rows, {}).filter(
      ([key]) => !isAi(key.split('|')[1]) && !['expected', 'cancelled'].includes(key.split('|')[4])
    ),
    start,
    now
  );
  const ai = period(
    matching(rows, {}).filter(
      ([key]) => isAi(key.split('|')[1]) && !['expected', 'cancelled'].includes(key.split('|')[4])
    ),
    start,
    now
  );
  const checked = checkSummary[0].totals;
  const eligible = all.success + all.failures + all.degraded;
  const missingExternalEvidence =
    Boolean(config.checksSecret) &&
    status.some(
      (item) =>
        (item.service === 'frontend' || item.service === 'public-health') &&
        item.status === 'Unknown'
    );
  const overall = status.some((item) => item.status === 'Unavailable')
    ? 'Unavailable'
    : active.length || status.some((item) => item.status === 'Degraded')
      ? 'Degraded'
      : !missingExternalEvidence && status.some((item) => item.status === 'Operational')
        ? 'Operational'
        : 'Unknown';
  return {
    updatedAt: now,
    start,
    end: now,
    metrics,
    previous,
    trend: bars(start, now, days === 1 ? hourMs : dayMs, (at, to) => ({
      at,
      value: period(
        matching(flatten(buckets.filter((bucket) => bucket.at >= at && bucket.at < to)), filters),
        at,
        to
      ),
    })),
    endpoints: endpoints.map((endpoint) => ({
      endpoint,
      metrics: period(matching(matched, { endpoint }), start, now),
    })),
    statuses: [...statuses].sort((a, b) => a[0] - b[0]),
    dependencies: dependencyStats(rows, filters.endpoint),
    services: status,
    checks: checkSummary,
    incidents: active.length,
    status: overall,
    monitoring: Boolean(config.checksSecret),
    objectives: {
      checkedAvailability: objective(
        config.objective.checkedAvailability,
        checked.availability,
        checked.success + checked.failed,
        'checks',
        checked.success + checked.failed >= 12 && checked.missing <= checked.expected * 0.2,
        checked.failed
      ),
      apiSuccess: objective(
        config.objective.apiSuccess,
        all.availability,
        eligible,
        'requests',
        eligible >= config.minRequests,
        all.failures + all.degraded
      ),
      nonAiP95: objective(
        config.objective.nonAiP95,
        nonAi.duration.p95,
        nonAi.duration.count,
        'ms',
        nonAi.duration.p95 !== null
      ),
      aiP95: objective(
        config.objective.aiP95,
        ai.duration.p95,
        ai.duration.count,
        'ms',
        ai.duration.p95 !== null
      ),
    },
  };
}

export function errorGroups(rows: Rows, state: State) {
  const groups = new Map<string, ErrorGroup>();
  for (const [key, cell] of rows) {
    const [kind, endpoint, ...tags] = key.split('|');
    const [service, operation, outcome, category] =
      kind === 'r'
        ? [endpoint, 'request-handling', tags[2], tags[3]]
        : [tags[0], tags[1], tags[2], tags[3]];
    if (!bad(outcome) || category === 'none' || category === 'limited') continue;
    const id = createHash('sha256')
      .update([service, endpoint, operation, category].join('|'))
      .digest('hex')
      .slice(0, 24);
    const before = groups.get(id);
    const newest = !before || before.last <= cell.last;
    const disposition = state.errors[id];
    groups.set(id, {
      id,
      service: service as Service,
      endpoint: endpoint as Endpoint,
      operation: operation as ErrorGroup['operation'],
      category: category as ErrorCategory,
      first: Math.min(before?.first ?? cell.first, cell.first),
      last: Math.max(before?.last ?? cell.last, cell.last),
      count: (before?.count ?? 0) + cell.count,
      severity: outcome === 'failure' || before?.severity === 'critical' ? 'critical' : 'warning',
      state:
        disposition && disposition.at >= Math.max(before?.last ?? 0, cell.last)
          ? disposition.state
          : 'open',
      trace: newest ? (cell.trace ?? before?.trace) : before.trace,
      deployment: newest ? (cell.deployment ?? null) : before.deployment,
      incident: state.incidents.find((entry) => entry.errorGroup === id)?.id,
    });
  }
  return [...groups.values()].sort((a, b) => b.last - a.last || a.id.localeCompare(b.id));
}

export function filteredTraces(traces: TraceSummary[], filters: MetricFilters, search?: string) {
  return traces.filter(
    (trace) =>
      (!filters.endpoint || trace.endpoint === filters.endpoint) &&
      (!filters.method || trace.method === filters.method) &&
      (!filters.status || String(trace.status).startsWith(filters.status)) &&
      (!filters.category || trace.error === filters.category) &&
      (!search || trace.id.includes(search) || trace.endpoint.includes(search))
  );
}

export async function deploymentsReport(
  store: ObserveStore,
  now: number
): Promise<DeploymentReport> {
  const records = await store.deployments();
  const runtime = deploymentInfo(now);
  const current = records.find((entry) => entry.id === runtime?.id) ?? null;
  const from = current ? Math.floor(current.firstObservedAt / hourMs) * hourMs : 0;
  const hours = Math.min(24, Math.floor((now - from) / hourMs) - 1);
  if (!current || hours < 1) return { updatedAt: now, current, records, impact: null };
  const span = hours * hourMs;
  const buckets = await store.buckets(from - span, from + hourMs + span);
  const before = flatten(buckets.filter(({ at }) => at < from));
  const after = flatten(buckets.filter(({ at }) => at >= from + hourMs));
  const failed = (rows: Rows) =>
    dependencyStats(rows)
      .filter((item) => item.operation !== 'cache-lookup')
      .reduce((sum, item) => sum + item.failures, 0);
  const aiFailures = (rows: Rows) =>
    period(
      rows.filter(([key]) => isAi(key.split('|')[1])),
      0,
      hourMs
    ).failures;
  return {
    updatedAt: now,
    current,
    records,
    impact: {
      before: period(before, from - span, from),
      after: period(after, from + hourMs, from + hourMs + span),
      windowHours: hours,
      dependencyFailures: [failed(before), failed(after)],
      aiFailures: [aiFailures(before), aiFailures(after)],
    },
  };
}
