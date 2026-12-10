import { Redis } from '@upstash/redis';
import { careerEligibilitySuffix, careerRedisPrefix } from '../../shared/operations.ts';
import type {
  Application,
  ApplicationSummary,
  Assessment,
  AssessmentSummary,
  DeliveryLog,
  Reminder,
  Settings,
} from '../../shared/career.ts';

export type Buckets = {
  applications: Application;
  summaries: ApplicationSummary;
  assessments: Assessment;
  assessmentIndex: AssessmentSummary;
  reminders: Reminder;
  settings: Settings;
  delivery: DeliveryLog;
};
type Bucket = keyof Buckets;
type Check = { bucket: Bucket; id: string; revision?: number; exists?: boolean };
type Change = { bucket: Bucket; id: string; value?: Buckets[Bucket]; expires?: number };
export type Transaction = {
  checks: Check[];
  changes: Change[];
  applicationCaps?: { active: number; archived: number };
  cap?: { bucket: Bucket; maximum: number };
  removeRemindersFor?: string;
  unlinkAssessment?: { id: string; now: number };
  uniqueReminder?: { id: string; signature: string };
  settingsAt?: number;
};
export type TransactionResult = 'ok' | 'conflict' | 'capacity' | 'missing' | 'busy';
export type CareerStore = {
  read<K extends Bucket>(bucket: K, id: string): Promise<Buckets[K] | null>;
  list<K extends Bucket>(bucket: K): Promise<Buckets[K][]>;
  counts(buckets: Bucket[]): Promise<number[]>;
  initializeEligibility(): Promise<boolean>;
  dueReminders(now: number, interviews: boolean): Promise<Reminder[]>;
  commit(transaction: Transaction): Promise<TransactionResult>;
  allow(
    category: 'write' | 'read' | 'ai' | 'draft',
    limit: number,
    seconds: number
  ): Promise<boolean>;
  acquire(hash: string): Promise<boolean>;
  cache(assessment: Assessment): Promise<void>;
  cached(hash: string): Promise<Assessment | null>;
};
const buckets = [
  'applications',
  'summaries',
  'assessments',
  'assessmentIndex',
  'reminders',
  'settings',
  'delivery',
] as const satisfies readonly Bucket[];
const prefix = careerRedisPrefix;
const transactionScript = `
local input = cjson.decode(ARGV[1])
for _, check in ipairs(input.checks) do
  local current = redis.call('HGET', KEYS[check.key], check.id)
  if check.exists and not current then return 'missing' end
  if check.revision then
    local version = current and cjson.decode(current).revision or 0
    if version ~= check.revision then return 'conflict' end
  end
end
if input.settingsAt then
  local settings = cjson.decode(input.changes[1].value)
  if not settings.enabled then
    local saved = redis.call('HGET', KEYS[7], 'state')
    if saved then
      for _, item in ipairs(cjson.decode(saved).entries) do
        if item.leaseAt and item.leaseAt + 120000 > input.settingsAt then return 'busy' end
      end
    end
  end
end
if input.cap then
  if redis.call('HLEN', KEYS[input.cap.key]) >= input.cap.maximum then return 'capacity' end
end
if input.applicationCaps then
  local counts = { active = 0, archived = 0 }
  local id = input.changes[1].id
  local target = cjson.decode(input.changes[1].value).archivedAt == cjson.null and 'active' or 'archived'
  local previous = redis.call('HGET', KEYS[2], id)
  local previousTarget = previous and (cjson.decode(previous).archivedAt == cjson.null and 'active' or 'archived')
  if previousTarget ~= target then
    for _, row in ipairs(redis.call('HVALS', KEYS[2])) do
      local key = cjson.decode(row).archivedAt == cjson.null and 'active' or 'archived'
      counts[key] = counts[key] + 1
    end
    if counts[target] >= input.applicationCaps[target] then return 'capacity' end
  end
end
if input.uniqueReminder then
  local rows = redis.call('HGETALL', KEYS[5])
  for i = 1, #rows, 2 do
    if rows[i] ~= input.uniqueReminder.id then
      local row = cjson.decode(rows[i + 1])
      local app = row.applicationId == cjson.null and '' or row.applicationId
      local signature = app .. '|' .. row.type .. '|' .. row.dueAt .. '|' .. row.title
      if row.completedAt == cjson.null and signature == input.uniqueReminder.signature then return 'conflict' end
    end
  end
end
if input.unlinkAssessment then
  local rows = redis.call('HGETALL', KEYS[2])
  for i = 1, #rows, 2 do
    local row = cjson.decode(rows[i + 1])
    if row.assessmentId == input.unlinkAssessment.id then
      local app = cjson.decode(redis.call('HGET', KEYS[1], rows[i]))
      row.assessmentId = cjson.null
      row.revision = row.revision + 1
      row.updatedAt = input.unlinkAssessment.now
      app.assessmentId = cjson.null
      app.revision = row.revision
      app.updatedAt = row.updatedAt
      redis.call('HSET', KEYS[1], rows[i], (cjson.encode(app):gsub('"interviews":{}', '"interviews":[]')))
      redis.call('HSET', KEYS[2], rows[i], (cjson.encode(row):gsub('"interviews":{}', '"interviews":[]')))
    end
  end
end
if input.removeRemindersFor then
  local rows = redis.call('HGETALL', KEYS[5])
  for i = 1, #rows, 2 do
    if cjson.decode(rows[i + 1]).applicationId == input.removeRemindersFor then
      redis.call('HDEL', KEYS[5], rows[i])
    end
  end
end
for _, change in ipairs(input.changes) do
  if change.value then
    redis.call('HSET', KEYS[change.key], change.id, change.value)
    if input.settingsAt and change.key == 6 then
      redis.call('SET', KEYS[8], cjson.decode(change.value).enabled and '1' or '0')
    end
    if change.expires then redis.call('EXPIRE', KEYS[change.key], change.expires) end
  else
    redis.call('HDEL', KEYS[change.key], change.id)
  end
end
return 'ok'
`;
const dueScript = `
local rows = redis.call('HVALS', KEYS[1])
local active = {}
local due = {}
for _, encoded in ipairs(rows) do
  local row = cjson.decode(encoded)
  local isInterview = row.type == 'Interview reminder'
  local snoozed = row.snoozedUntil ~= cjson.null
  local at = snoozed and row.snoozedUntil or row.dueAt
  local eligible = (isInterview and ARGV[5] == '1' and at > ARGV[3] and at <= (snoozed and ARGV[1] or ARGV[4]))
    or (not isInterview and at > ARGV[2] and at <= ARGV[1])
  if row.completedAt == cjson.null and eligible then
    local app = row.applicationId
    if app ~= cjson.null and active[app] == nil then
      local stored = redis.call('HGET', KEYS[2], app)
      active[app] = stored and cjson.decode(stored).archivedAt == cjson.null
    end
    if app == cjson.null or active[app] then table.insert(due, encoded) end
  end
end
return due
`;
const initializeEligibility = `
local flag = redis.call('GET', KEYS[2])
if flag then return tonumber(flag) end
local current = redis.call('HGET', KEYS[1], 'owner')
local enabled = current and cjson.decode(current).enabled
redis.call('SET', KEYS[2], enabled and '1' or '0')
return enabled and 1 or 0
`;
const rateScript = `
local value = redis.call('INCR', KEYS[1])
if value == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return value
`;

export function redisCareerStore(redis: Redis, namespace = prefix): CareerStore {
  const key = (bucket: string) => namespace + bucket;
  const position = (bucket: Bucket) => buckets.findIndex((name) => name === bucket) + 1;
  return {
    read: (bucket, id) => redis.hget(key(bucket), id),
    async list(bucket) {
      const rows = await redis.hgetall<Record<string, Buckets[typeof bucket]>>(key(bucket));
      return Object.values(rows ?? {});
    },
    async dueReminders(now, interviews) {
      const timestamp = (offset: number) => new Date(now + offset * 60_000).toISOString();
      return redis.eval<(string | number)[], Reminder[]>(
        dueScript,
        [key('reminders'), key('summaries')],
        [timestamp(0), timestamp(-3 * 24 * 60), timestamp(-180), timestamp(60), interviews ? 1 : 0]
      );
    },
    async initializeEligibility() {
      return (
        (await redis.eval<[], number>(
          initializeEligibility,
          [key('settings'), key(careerEligibilitySuffix)],
          []
        )) === 1
      );
    },
    async counts(selected) {
      const pipeline = redis.pipeline();
      for (const bucket of selected) pipeline.hlen(key(bucket));
      return pipeline.exec<number[]>();
    },
    commit(input) {
      const mapped = {
        ...input,
        cap: input.cap && { ...input.cap, key: position(input.cap.bucket) },
        checks: input.checks.map((check) => ({ ...check, key: position(check.bucket) })),
        changes: input.changes.map((change) => ({
          ...change,
          key: position(change.bucket),
          value: change.value && JSON.stringify(change.value),
        })),
      };
      return redis.eval(transactionScript, [...buckets, careerEligibilitySuffix].map(key), [
        JSON.stringify(mapped),
      ]);
    },
    async allow(category, limit, seconds) {
      return (
        (await redis.eval<number[], number>(rateScript, [key('rate:' + category)], [seconds])) <=
        limit
      );
    },
    async acquire(hash) {
      return (await redis.set(key('lock:' + hash), '1', { nx: true, ex: 25 })) === 'OK';
    },
    async cache(assessment) {
      await redis.set(key('cache:' + assessment.hash), assessment, { ex: 3 * 86400 });
    },
    cached: (hash) => redis.get<Assessment>(key('cache:' + hash)),
  };
}

export function connectCareer(signal: AbortSignal) {
  return redisCareerStore(Redis.fromEnv({ signal, retry: false }));
}
