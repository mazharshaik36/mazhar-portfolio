import { Redis } from '@upstash/redis';
import { careerEligibilitySuffix, careerRedisPrefix } from '../../shared/operations.ts';
import type { DeliveryLog } from '../../shared/career.ts';
import type { MonitorHistory } from '../../shared/operations.ts';
import { dayMs } from '../../shared/analytics.ts';
import type {
  Alert,
  AlertSettings,
  Deployment,
  ErrorGroup,
  ExternalCheck,
  Incident,
  Service,
  ServiceObservation,
  Trace,
  TraceSummary,
} from '../../shared/observability.ts';
import { checkInterval, deploymentInfo, hourMs, tracesPerDay } from './config.ts';
import type { ObserveConfig } from './config.ts';

export const histogram = [
  10, 25, 50, 100, 200, 350, 500, 750, 1000, 1500, 2500, 5000, 7500, 10000, 20000, 30000, 60000,
] as const;
export type Cell = {
  count: number;
  sum: number;
  min: number;
  max: number;
  bins: number[];
  first: number;
  last: number;
  fallback?: number;
  input?: number;
  output?: number;
  trace?: { id: string; at: number };
  deployment?: string;
};
export type Bucket = { at: number; cells: Record<string, Cell> };
export type ErrorDisposition = { state: ErrorGroup['state']; at: number };
export type State = {
  revision: number;
  incidents: Incident[];
  errors: Record<string, ErrorDisposition>;
  alerts: (Alert & { lease?: string })[];
  settings: AlertSettings;
  monitor?: MonitorHistory;
  careerEnabled?: boolean | null;
};

const updateService = `
local function updateService(key, service, at, duration, outcome, category, interval)
  if outcome == 'expected' or outcome == 'cancelled' then return end
  local saved = redis.call('HGET', key, service)
  local health = saved and cjson.decode(saved) or {at=0, fails=0, successAt=cjson.null, failureAt=cjson.null}
  if at < health.at then
    if outcome == 'success' and (health.successAt == cjson.null or at > health.successAt) then health.successAt = at end
    if outcome ~= 'success' and (health.failureAt == cjson.null or at > health.failureAt) then health.failureAt = at end
  else
    if interval and math.floor(at / interval) - math.floor(health.at / interval) > 1 then health.fails = 0 end
    health.at = at; health.latency = duration; health.error = category; health.outcome = outcome
    if outcome == 'success' then health.fails = 0; health.successAt = at
    else health.fails = health.fails + 1; health.failureAt = at end
  end
  redis.call('HSET', key, service, cjson.encode(health))
end
`;

const record =
  updateService +
  `
local trace, items, marks, metadata = cjson.decode(ARGV[1]), cjson.decode(ARGV[2]), cjson.decode(ARGV[3]), cjson.decode(ARGV[4])
local limits, expires, traceExpires, maxTraces = cjson.decode(ARGV[5]), tonumber(ARGV[6]), tonumber(ARGV[7]), tonumber(ARGV[8])
local hour, oldest = tonumber(ARGV[9]), tonumber(ARGV[10])
redis.call('ZADD', KEYS[2], hour, hour)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', '(' .. oldest)
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[11]))
for _, item in ipairs(items) do
  local saved = redis.call('HGET', KEYS[1], item.key)
  local cell = saved and cjson.decode(saved) or {count=0, sum=0, min=item.duration, max=item.duration, first=item.at, last=item.at, bins={}}
  cell.count = cell.count + 1
  cell.sum = cell.sum + item.duration
  cell.min = math.min(cell.min, item.duration); cell.max = math.max(cell.max, item.duration)
  cell.first = math.min(cell.first, item.at)
  for i, limit in ipairs(limits) do
    cell.bins[i] = cell.bins[i] or 0
    if item.duration <= limit and (i == 1 or item.duration > limits[i-1]) then cell.bins[i] = cell.bins[i] + 1 end
  end
  local overflow = #limits + 1
  cell.bins[overflow] = (cell.bins[overflow] or 0) + (item.duration > limits[#limits] and 1 or 0)
  if item.at >= cell.last then
    cell.last = item.at
    if item.trace then cell.trace = item.trace end
    if item.deployment then cell.deployment = item.deployment end
  end
  if item.fallback then cell.fallback = (cell.fallback or 0) + 1 end
  if item.input ~= nil then cell.input = (cell.input or 0) + item.input end
  if item.output ~= nil then cell.output = (cell.output or 0) + item.output end
  redis.call('HSET', KEYS[1], item.key, cjson.encode(cell))
end
redis.call('EXPIREAT', KEYS[1], expires)
for _, sample in ipairs(marks) do updateService(KEYS[3], sample.service, sample.at, sample.duration, sample.outcome, sample.error) end
redis.call('EXPIRE', KEYS[3], tonumber(ARGV[11]))
if trace ~= cjson.null then
  local previous = redis.call('HGET', KEYS[5], trace.id)
  if not previous then
    redis.call('ZADD', KEYS[4], trace.at, cjson.encode(trace))
    redis.call('HSET', KEYS[5], trace.id, ARGV[12])
    local count = redis.call('ZCARD', KEYS[4])
    if count > maxTraces then
      local evicted = redis.call('ZRANGE', KEYS[4], 0, count-maxTraces-1)
      for _, row in ipairs(evicted) do redis.call('HDEL', KEYS[5], cjson.decode(row).id) end
      redis.call('ZREMRANGEBYRANK', KEYS[4], 0, count-maxTraces-1)
    end
    redis.call('EXPIREAT', KEYS[4], traceExpires)
    redis.call('EXPIREAT', KEYS[5], traceExpires)
  end
end
if metadata ~= cjson.null then
  local previous = redis.call('HGET', KEYS[6], metadata.id)
  local prior = previous and cjson.decode(previous)
  if prior then
    metadata.firstObservedAt = math.min(metadata.firstObservedAt, prior.firstObservedAt)
    metadata.lastObservedAt = math.max(metadata.lastObservedAt, prior.lastObservedAt)
  end
  redis.call('ZADD', KEYS[7], metadata.lastObservedAt, metadata.id)
  redis.call('HSET', KEYS[6], metadata.id, cjson.encode(metadata))
  local count = redis.call('ZCARD', KEYS[7])
  if count > 32 then
    local evicted = redis.call('ZRANGE', KEYS[7], 0, count-33)
    for _, id in ipairs(evicted) do redis.call('HDEL', KEYS[6], id) end
    redis.call('ZREMRANGEBYRANK', KEYS[7], 0, count-33)
  end
  redis.call('EXPIRE', KEYS[6], 7776000)
  redis.call('EXPIRE', KEYS[7], 7776000)
end
return 1
`;

const recordChecks =
  updateService +
  `
if ARGV[4] == '1' then
  if not redis.call('SET', KEYS[#KEYS], 'active', 'NX', 'EX', 30) then return false end
end
local output = {}
for _, entry in ipairs(cjson.decode(ARGV[1])) do
  local inserted = redis.call('HSETNX', KEYS[entry.key], entry.field, entry.json)
  local encoded = entry.json
  if inserted == 1 then
    redis.call('EXPIREAT', KEYS[entry.key], entry.expires)
    local item = cjson.decode(encoded)
    updateService(KEYS[1], item.target, item.at, item.duration,
      item.ok and 'success' or 'failure', item.ok and 'none' or 'upstream', tonumber(ARGV[3]))
    redis.call('EXPIRE', KEYS[1], ARGV[2])
  else
    encoded = redis.call('HGET', KEYS[entry.key], entry.field)
  end
  output[#output+1] = {inserted, encoded}
end
return output
`;

const stateSwap = `
local before = tonumber(redis.call('GET', KEYS[1]) or '0')
if before ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], before+1)
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[6])
redis.call('SET', KEYS[3], ARGV[3], 'EX', ARGV[7])
redis.call('SET', KEYS[4], ARGV[4], 'EX', ARGV[8])
redis.call('SET', KEYS[5], ARGV[5])
return 1
`;

function decoded<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

type HashReply = Record<string, unknown> | unknown[] | null;

function hashCells<T>(reply: HashReply) {
  if (!Array.isArray(reply)) {
    return Object.fromEntries(
      Object.entries(reply ?? {}).map(([field, value]) => [field, decoded<T>(value)])
    );
  }
  // Upstash leaves HGETALL as alternating fields and values when deserialization is disabled.
  const entries: [string, T][] = [];
  for (let index = 0; index + 1 < reply.length; index += 2) {
    entries.push([String(reply[index]), decoded<T>(reply[index + 1])]);
  }
  return Object.fromEntries(entries);
}

function days(start: number, end: number) {
  const result: number[] = [];
  for (let day = Math.floor(start / dayMs); day <= Math.floor(end / dayMs); day++) result.push(day);
  return result;
}

export function compactState(state: State, config: ObserveConfig, now: number) {
  state.incidents = state.incidents
    .filter(
      (entry) => (entry.resolvedAt ?? entry.recoveredAt ?? now) >= now - config.incidentDays * dayMs
    )
    .sort(
      (a, b) =>
        Number(Boolean(a.recoveredAt || a.resolvedAt)) -
          Number(Boolean(b.recoveredAt || b.resolvedAt)) || b.openedAt - a.openedAt
    )
    .slice(0, 200);
  state.alerts = state.alerts
    .filter((entry) => entry.at >= now - config.alertDays * dayMs)
    .sort(
      (a, b) =>
        Number(a.status === 'delivered' || a.status === 'failed') -
          Number(b.status === 'delivered' || b.status === 'failed') || b.at - a.at
    )
    .slice(0, 200);
  state.errors = Object.fromEntries(
    Object.entries(state.errors)
      .filter(([, value]) => value.at >= now - config.metricDays * dayMs)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, 250)
  );
  return state;
}

export function createObservabilityStore(
  redis: Redis,
  config: ObserveConfig,
  prefix = 'portfolio-observability-v1',
  careerPrefix = careerRedisPrefix
) {
  const key = (suffix: string) => prefix + ':' + suffix;
  const serviceKey = key('service-health');
  const stateKeys = [
    'state-revision',
    'incidents',
    'error-dispositions',
    'alert-deliveries',
    'alert-settings',
  ].map(key);
  const metricSeconds = (config.metricDays + 1) * 86_400;
  const index = key('metric-index');
  async function state(now: number) {
    const [revision, incidents, errors, alerts, settings, career] = await redis.mget<unknown[]>(
      ...stateKeys,
      careerPrefix + careerEligibilitySuffix
    );
    const saved: AlertSettings & { monitor?: MonitorHistory } =
      decoded<AlertSettings & { monitor?: MonitorHistory }>(settings) ?? config.defaults;
    return compactState(
      {
        revision: Number(revision ?? 0),
        incidents: decoded<Incident[]>(incidents) ?? [],
        errors: decoded<Record<string, ErrorDisposition>>(errors) ?? {},
        alerts: decoded<State['alerts']>(alerts) ?? [],
        settings: {
          minimumSeverity: saved.minimumSeverity,
          cooldownMinutes: saved.cooldownMinutes,
        },
        monitor: saved.monitor,
        careerEnabled: career == null ? null : String(career) === '1',
      },
      config,
      now
    );
  }
  async function checkBatch(items: ExternalCheck[], exclusive = false) {
    const days = new Map<number, number>();
    const keys = [serviceKey];
    const entries = items.map((item) => {
      const day = Math.floor(item.at / dayMs);
      if (!days.has(day)) {
        keys.push(key('checks:' + day));
        days.set(day, keys.length);
      }
      return {
        key: days.get(day),
        field: item.target + ':' + Math.floor(item.at / checkInterval),
        json: JSON.stringify(item),
        expires: (day + 1 + config.metricDays) * 86_400,
      };
    });
    if (exclusive) keys.push(key('fallback-report-lock'));
    const result = await redis.eval<unknown[], [number, unknown][] | null>(recordChecks, keys, [
      JSON.stringify(entries),
      metricSeconds,
      checkInterval,
      exclusive ? '1' : '0',
    ]);
    return result
      ? result.map(([inserted, check]) => ({
          inserted: inserted === 1,
          check: decoded<ExternalCheck>(check),
        }))
      : null;
  }
  return {
    async record(trace: Trace, sampled: boolean, metadata = deploymentInfo(trace.at)) {
      const hour = Math.floor(trace.at / hourMs);
      const day = Math.floor(trace.at / dayMs);
      const { spans, ...summary } = trace;
      const details = sampled ? { id: trace.id, at: trace.at } : undefined;
      const base = { trace: details, deployment: trace.deployment ?? undefined };
      const rows = [
        {
          ...base,
          key: ['r', trace.endpoint, trace.method, trace.status, trace.outcome, trace.error].join(
            '|'
          ),
          at: trace.at,
          duration: trace.duration,
          fallback: trace.fallback,
        },
      ];
      const metrics = [
        ...rows,
        ...spans
          .filter((span) => span.service)
          .map((span) => ({
            ...base,
            key: [
              'd',
              trace.endpoint,
              span.service,
              span.operation,
              span.outcome,
              span.error,
              span.model ?? '',
              span.cache ?? '',
            ].join('|'),
            at: trace.at + span.offset,
            duration: span.duration,
            input: span.tokens?.input,
            output: span.tokens?.output,
          })),
      ];
      const marks = [
        {
          service: trace.endpoint,
          at: trace.at + trace.duration,
          duration: trace.duration,
          outcome: trace.outcome,
          error: trace.error,
        },
        ...spans
          .filter((span) => span.service && !span.cache)
          .map((span) => ({
            service: span.service,
            at: trace.at + span.offset + span.duration,
            duration: span.duration,
            outcome: span.outcome,
            error: span.error,
          })),
      ].sort((a, b) => a.at - b.at);
      await redis.eval(
        record,
        [
          key('metric:' + hour),
          index,
          serviceKey,
          key('traces:' + day),
          key('trace-details:' + day),
          key('deployments'),
          key('deployment-index'),
        ],
        [
          JSON.stringify(sampled ? summary : null),
          JSON.stringify(metrics),
          JSON.stringify(marks),
          JSON.stringify(metadata),
          JSON.stringify(histogram),
          (hour + 1 + config.metricDays * 24) * 3600,
          (day + 1 + config.traceDays) * 86_400,
          tracesPerDay,
          hour,
          hour - config.metricDays * 24 + 1,
          metricSeconds,
          JSON.stringify(spans),
        ]
      );
    },
    async buckets(start: number, end: number) {
      const first = Math.floor(start / hourMs);
      const last = Math.floor((end - 1) / hourMs);
      const hours = await redis.zrange<string[]>(index, first, last, { byScore: true });
      const result: Bucket[] = [];
      for (let i = 0; i < hours.length; i += 24) {
        const part = hours.slice(i, i + 24);
        const batch = redis.pipeline();
        for (const hour of part) batch.hgetall(key('metric:' + hour));
        const replies = await batch.exec<HashReply[]>();
        part.forEach((hour, index) => {
          const cells = hashCells<Cell>(replies[index]);
          if (Object.keys(cells).length) result.push({ at: Number(hour) * hourMs, cells });
        });
      }
      return result;
    },
    async observations() {
      const values = await redis.hgetall<Record<string, unknown>>(serviceKey);
      return hashCells<ServiceObservation>(values) as Partial<Record<Service, ServiceObservation>>;
    },
    checkBatch,
    async check(item: ExternalCheck) {
      return (await checkBatch([item]))[0].inserted;
    },
    async careerDeliveryUsage(now: number) {
      const value = await redis.hget(careerPrefix + 'delivery', 'state');
      const log = decoded<DeliveryLog | null>(value);
      const updatedAt = Math.max(log?.lastScheduledAt ?? 0, log?.lastManualAt ?? 0);
      return {
        attempts: log?.attempts.filter((at) => at >= now - 2 * dayMs).length ?? 0,
        processingAt: updatedAt || null,
      };
    },
    async careerAiUsed() {
      return Number((await redis.get(careerPrefix + 'rate:ai')) ?? 0);
    },
    async checks(start: number, end: number) {
      const batch = redis.pipeline();
      const parts = days(start, end);
      for (const day of parts) batch.hvals(key('checks:' + day));
      const replies = await batch.exec<unknown[][]>();
      return replies
        .flat()
        .map((value) => decoded<ExternalCheck>(value))
        .filter((item) => item.at >= start && item.at < end);
    },
    async traces(start: number, end: number) {
      const batch = redis.pipeline();
      for (const day of days(start, end))
        batch.zrange(key('traces:' + day), start, end - 1, { byScore: true });
      const replies = await batch.exec<unknown[][]>();
      return replies
        .flat()
        .map((value) => decoded<TraceSummary>(value))
        .sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
    },
    async trace(id: string, at: number) {
      const value = await redis.hget<unknown>(key('trace-details:' + Math.floor(at / dayMs)), id);
      return value ? decoded<Trace['spans']>(value) : null;
    },
    async deployments() {
      const values = await redis.hvals(key('deployments'));
      return values
        .map((value) => decoded<Deployment>(value))
        .sort((a, b) => b.lastObservedAt - a.lastObservedAt);
    },
    state,
    async edit<T>(now: number, change: (previous: State) => T): Promise<T> {
      for (let attempt = 0; attempt < 5; attempt++) {
        const previous = await state(now);
        const result = change(previous);
        compactState(previous, config, now);
        const updated = await redis.eval<unknown[], number>(stateSwap, stateKeys, [
          previous.revision,
          JSON.stringify(previous.incidents),
          JSON.stringify(previous.errors),
          JSON.stringify(previous.alerts),
          JSON.stringify({ ...previous.settings, monitor: previous.monitor }),
          (config.incidentDays + 1) * 86_400,
          metricSeconds,
          (config.alertDays + 1) * 86_400,
        ]);
        if (updated === 1) return result;
      }
      throw new Error('Observability state changed concurrently');
    },
  };
}
export type ObserveStore = ReturnType<typeof createObservabilityStore>;

export function connectObservability(config: ObserveConfig, deadline?: AbortSignal) {
  const redis = Redis.fromEnv({
    signal: () =>
      deadline ? AbortSignal.any([deadline, AbortSignal.timeout(3200)]) : AbortSignal.timeout(3200),
    retry: false,
    automaticDeserialization: false,
  });
  return createObservabilityStore(redis, config);
}
