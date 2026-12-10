import { hourMs, observabilityConfig } from '../server/observability/config.ts';
import { histogram } from '../server/observability/store.ts';
import { adminHealth, publicHealth } from '../server/observability/http.ts';

export function browserHealth(at) {
  const config = observabilityConfig({});
  const current = { revision: 0, incidents: [], errors: {}, alerts: [], settings: config.defaults };
  const fail = { count: 1, sum: 150, min: 150, max: 150, first: at - 5000, last: at - 5000 };
  const bins = [...histogram, Infinity];
  const bucketFor = (duration, count) =>
    bins.map((bound, index) =>
      index === bins.findIndex((limit) => duration <= limit) ? count : 0
    );
  const traces = Array.from({ length: 13 }, (_, index) => ({
    id: '11111111-1111-4111-8111-' + (900 + index).toString().padStart(12, '0'),
    at: at - 5000 - index * 100,
    endpoint: 'analytics-admin',
    method: 'GET',
    status: index === 0 ? 503 : 200,
    duration: 150,
    outcome: index === 0 ? 'failure' : 'success',
    error: index === 0 ? 'timeout' : 'none',
    fallback: false,
    deployment: null,
    dependencies: 1,
  }));
  const trace = { id: traces[0].id, at: traces[0].at };
  const cells = {
    'r|analytics-admin|GET|200|success|none': {
      ...fail,
      count: 24,
      sum: 3600,
      bins: bucketFor(150, 24),
    },
    'r|analytics-admin|GET|503|failure|timeout': { ...fail, bins: bucketFor(150, 1), trace },
    'd|analytics-admin|redis|redis-command|success|none||': {
      ...fail,
      sum: 12,
      min: 12,
      max: 12,
      bins: bucketFor(12, 1),
    },
  };
  current.careerEnabled = false;
  const store = {
    careerAiUsed: async () => 3,
    buckets: async (start, end) => {
      const time = Math.floor((at - 5000) / hourMs) * hourMs;
      return time >= Math.floor(start / hourMs) * hourMs && time < end ? [{ at: time, cells }] : [];
    },
    checks: async () => [],
    observations: async () => ({
      'analytics-admin': {
        at: at - 5000,
        latency: 150,
        successAt: at - 6000,
        failureAt: at - 5000,
        fails: 1,
        outcome: 'failure',
        error: 'timeout',
      },
      redis: {
        at: at - 5000,
        latency: 12,
        successAt: at - 5000,
        failureAt: null,
        fails: 0,
        outcome: 'success',
        error: 'none',
      },
    }),
    deployments: async () => [],
    state: async () => structuredClone(current),
    edit: async (_time, change) => change(current),
    traces: async (start, end) => traces.filter((item) => item.at >= start && item.at < end),
    trace: async (id) => [
      {
        id: '1',
        parent: id,
        operation: 'authentication',
        offset: 0,
        duration: 100,
        outcome: 'success',
        error: 'none',
      },
      {
        id: '2',
        parent: '1',
        operation: 'redis-command',
        offset: 10,
        duration: 12,
        service: 'redis',
        outcome: 'success',
        error: 'none',
      },
      {
        id: '3',
        parent: id,
        operation: 'analytics-aggregation',
        offset: 20,
        duration: 130,
        outcome: 'failure',
        error: 'timeout',
      },
    ],
  };
  return { admin: adminHealth(config, () => store), public: publicHealth(config, () => store) };
}
