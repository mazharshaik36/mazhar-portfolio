import { Redis } from '@upstash/redis';
import { dayMs } from '../../shared/analytics.ts';
import type { Activity } from '../../shared/analytics.ts';

export type PendingActivity = Omit<Activity, 'visitorType'>;
export type IndexedActivity = { cursor: string; event: Activity };
export type ReadWindow = { start: number; end: number; cursor?: string; session?: string };

export type PageWindow = Pick<ReadWindow, 'start' | 'end'> & { page: number; pageSize: number };
export type IndexedPage = { rows: IndexedActivity[]; totalRecords: number; page: number };

export interface AnalyticsStore {
  track(rows: PendingActivity[], rateKey: string, retentionDays: number): Promise<boolean>;
  read(window: ReadWindow): AsyncIterable<IndexedActivity>;
  numberedPage?(window: PageWindow): Promise<IndexedPage>;
  allowLogin(rateKey: string): Promise<boolean>;
  saveSession(key: string, seconds: number): Promise<void>;
  hasSession(key: string): Promise<boolean>;
  removeSession(key: string): Promise<void>;
}

const dayCapacity = 500;
const readBatchSize = 5;
const namespace = 'portfolio-analytics-v1';

const rateLimit = `
local function take(global, address, maxGlobal, maxAddress, seconds)
  if tonumber(redis.call('GET', global) or '0') >= maxGlobal or
     tonumber(redis.call('GET', address) or '0') >= maxAddress then return false end
  if redis.call('INCR', global) == 1 then redis.call('EXPIRE', global, seconds) end
  if redis.call('INCR', address) == 1 then redis.call('EXPIRE', address, seconds) end
  return true
end
`;

const record =
  rateLimit +
  `
local eventsKey, visitorKey, sessionTypeKey, journeyKey, global, address = unpack(KEYS)
if not take(global, address, 120, 20, 60) then return 0 end

local count = tonumber(ARGV[1])
local retention, expires, capacity = tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local session = ARGV[5]
local pending, seen = {}, {}
for i = 1, count do
  local dedupeKey = KEYS[6 + i]
  if not seen[dedupeKey] and redis.call('EXISTS', dedupeKey) == 0 then
    seen[dedupeKey] = true
    pending[#pending + 1] = i
  end
end
if #pending == 0 then return 1 end
if redis.call('ZCARD', eventsKey) + #pending > capacity then return 0 end

local visitorFirst = redis.call('GET', visitorKey)
local classification = redis.call('GET', sessionTypeKey)
if not classification then
  classification = (not visitorFirst or visitorFirst == session) and 'First-time' or 'Returning'
end
redis.call('SET', visitorKey, visitorFirst or session, 'EX', retention)
redis.call('SET', sessionTypeKey, classification, 'EX', retention)
for _, i in ipairs(pending) do
  local row = cjson.decode(ARGV[5 + i * 2])
  row.visitorType = classification
  local member = ARGV[4 + i * 2] .. '\\t' .. cjson.encode(row)
  redis.call('ZADD', eventsKey, 0, member)
  redis.call('ZADD', journeyKey, 0, member)
  redis.call('SET', KEYS[6 + i], '1', 'EX', retention)
end
redis.call('EXPIREAT', eventsKey, expires)
redis.call('EXPIREAT', journeyKey, expires)
return 1
`;

const loginRate =
  rateLimit +
  `
if take(KEYS[1], KEYS[2], 30, 6, 900) then return 1 end
return 0
`;

// Count each UTC bucket, then retrieve only the requested ranks within the same Redis operation.
const numberedRead = `
local lower, upper = ARGV[1], ARGV[2]
local page, size = tonumber(ARGV[3]), tonumber(ARGV[4])
local counts, total = {}, 0
for i, key in ipairs(KEYS) do
  counts[i] = redis.call('ZLEXCOUNT', key, lower, upper)
  total = total + counts[i]
end
page = math.min(page, math.max(1, math.ceil(total / size)))
local offset, remaining, rows = (page - 1) * size, size, {}
for i, key in ipairs(KEYS) do
  if remaining == 0 then break end
  if offset >= counts[i] then
    offset = offset - counts[i]
  else
    local batch = redis.call('ZREVRANGEBYLEX', key, upper, lower, 'LIMIT', offset, remaining)
    for _, row in ipairs(batch) do rows[#rows + 1] = row end
    remaining = remaining - #batch
    offset = 0
  end
end
return {total, page, rows}
`;

function timestampKey(time: number) {
  return String(time).padStart(13, '0');
}

function decode(member: string): IndexedActivity {
  const separator = member.indexOf('\t');
  return { cursor: member.slice(0, separator), event: JSON.parse(member.slice(separator + 1)) };
}

export function createStore(
  redis: Redis,
  prefix = namespace,
  ephemeralSeconds?: number
): AnalyticsStore {
  const key = (suffix: string) => `${prefix}:${suffix}`;
  const bucket = (day: number) => key(`day:${day}`);

  return {
    async track(rows, rateKey, retentionDays) {
      const { timestamp, visitor, session } = rows[0];
      const day = Math.floor(timestamp / dayMs);
      const retention = ephemeralSeconds ?? retentionDays * 86_400;
      const expires = ephemeralSeconds
        ? Math.floor(timestamp / 1000) + ephemeralSeconds
        : (day + 1) * 86_400 + retention;
      const window = Math.floor(timestamp / 60_000);
      const keys = [
        bucket(day),
        key(`visitor:${visitor}`),
        key(`class:${visitor}:${session}`),
        key(`journey:${session}:${day}`),
        key(`ingest:${window}`),
        key(`ingest:${window}:${rateKey}`),
        ...rows.map(({ id }) => key(`event:${id}`)),
      ];
      const fields = rows.flatMap((event, index) => [
        `${timestampKey(timestamp)}:${String(index).padStart(2, '0')}:${event.id}`,
        JSON.stringify(event),
      ]);
      const result = await redis.eval<unknown[], number>(record, keys, [
        rows.length,
        retention,
        expires,
        dayCapacity,
        session,
        ...fields,
      ]);
      return result === 1;
    },

    async *read({ start, end, cursor, session }) {
      if (end <= start) return;
      const lower: `(${string}` | `[${string}` = `[${timestampKey(start)}:`;
      const upper: `(${string}` | `[${string}` = `(${timestampKey(end)}:`;
      const firstDay = Math.floor(start / dayMs);
      const lastDay = Math.floor((end - 1) / dayMs);
      const cursorTime = cursor ? Number(cursor.slice(0, 13)) : undefined;
      const cursorDay = cursorTime === undefined ? undefined : Math.floor(cursorTime / dayMs);
      const min: `(${string}` | `[${string}` =
        session && cursor && (cursorTime ?? 0) >= start ? `(${cursor}~` : lower;
      const max: `(${string}` | `[${string}` =
        !session && cursor && (cursorTime ?? end) < end ? `(${cursor}\t` : upper;
      const step = session ? 1 : -1;
      let day = session
        ? Math.max(firstDay, cursorDay ?? firstDay)
        : Math.min(lastDay, cursorDay ?? lastDay);
      while (day >= firstDay && day <= lastDay) {
        const pipeline = redis.pipeline();
        for (let i = 0; i < readBatchSize && day >= firstDay && day <= lastDay; i++, day += step) {
          pipeline.zrange(
            session ? key(`journey:${session}:${day}`) : bucket(day),
            session ? min : max,
            session ? max : min,
            {
              byLex: true,
              rev: !session,
              offset: 0,
              count: dayCapacity,
            }
          );
        }
        const groups = await pipeline.exec<string[][]>();
        for (const group of groups) for (const row of group) yield decode(row);
      }
    },

    async numberedPage({ start, end, page, pageSize }) {
      if (end <= start) return { totalRecords: 0, page: 1, rows: [] };
      const keys: string[] = [];
      for (let day = Math.floor((end - 1) / dayMs); day >= Math.floor(start / dayMs); day--) {
        keys.push(bucket(day));
      }
      const [totalRecords, currentPage, rows] = await redis.eval<
        unknown[],
        [number, number, string[]]
      >(numberedRead, keys, [`[${timestampKey(start)}:`, `(${timestampKey(end)}:`, page, pageSize]);
      return { totalRecords, page: currentPage, rows: rows.map(decode) };
    },

    async allowLogin(rateKey) {
      return (await redis.eval(loginRate, [key('login'), key(`login:${rateKey}`)], [])) === 1;
    },
    async saveSession(id, seconds) {
      await redis.set(key(`admin:${id}`), '1', { ex: seconds });
    },
    async hasSession(id) {
      return (await redis.exists(key(`admin:${id}`))) === 1;
    },
    async removeSession(id) {
      await redis.del(key(`admin:${id}`));
    },
  };
}

export function connectStore(signal: AbortSignal, probe = false) {
  const redis = Redis.fromEnv({
    signal: () => AbortSignal.any([signal, AbortSignal.timeout(3500)]),
    retry: false,
    automaticDeserialization: false,
  });
  return probe ? createStore(redis, 'portfolio-analytics-probe-v1', 60) : createStore(redis);
}
