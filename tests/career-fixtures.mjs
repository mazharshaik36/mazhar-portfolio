import { observabilityConfig } from '../server/observability/config.ts';
import { careerRequest } from '../server/career/http.ts';

export const applicationFields = (overrides = {}) => ({
  company: 'Isolated Company',
  title: 'Backend Engineer',
  category: 'Engineering',
  source: 'LinkedIn',
  status: 'Saved',
  description: '',
  posting: '',
  location: '',
  workplace: '',
  employment: '',
  experience: '',
  minPay: null,
  maxPay: null,
  currency: '',
  contactName: '',
  contact: '',
  notes: '',
  milestones: {},
  interviews: [],
  campaignId: null,
  assessmentId: null,
  ...overrides,
});

export function memoryCareer() {
  const databases = new Map();
  const cache = new Map();
  const leases = new Set();
  const counts = new Map();
  const table = (key) => {
    if (!databases.has(key)) databases.set(key, new Map());
    return databases.get(key);
  };
  return {
    async read(bucket, id) {
      return structuredClone(table(bucket).get(id) ?? null);
    },
    async list(bucket) {
      return structuredClone([...table(bucket).values()]);
    },
    async dueReminders() {
      return structuredClone(
        [...table('reminders').values()].filter(
          (row) =>
            !row.applicationId || table('summaries').get(row.applicationId)?.archivedAt === null
        )
      );
    },
    async counts(buckets) {
      return buckets.map((key) => table(key).size);
    },
    async commit(input) {
      for (const check of input.checks) {
        const current = table(check.bucket).get(check.id);
        if (check.exists && !current) return 'missing';
        if (check.revision !== undefined && (current?.revision ?? 0) !== check.revision)
          return 'conflict';
      }
      if (input.cap && table(input.cap.bucket).size >= input.cap.maximum) return 'capacity';
      if (
        input.uniqueReminder &&
        [...table('reminders').values()].some(
          (row) =>
            row.id !== input.uniqueReminder.id &&
            row.completedAt === null &&
            [row.applicationId ?? '', row.type, row.dueAt, row.title].join('|') ===
              input.uniqueReminder.signature
        )
      )
        return 'conflict';
      if (input.removeRemindersFor) {
        for (const [key, value] of table('reminders'))
          if (value.applicationId === input.removeRemindersFor) table('reminders').delete(key);
      }
      if (input.unlinkAssessment) {
        for (const bucket of ['applications', 'summaries']) {
          for (const record of table(bucket).values()) {
            if (record.assessmentId === input.unlinkAssessment.id) {
              record.assessmentId = null;
              record.revision++;
              record.updatedAt = input.unlinkAssessment.now;
            }
          }
        }
      }
      for (const change of input.changes) {
        if (change.value) table(change.bucket).set(change.id, structuredClone(change.value));
        else table(change.bucket).delete(change.id);
      }
      return 'ok';
    },
    async allow(category, capacity) {
      // Reads/writes are local fixture calls. Explicitly model AI quotas for the unit tests.
      if (category !== 'ai' && category !== 'draft') return true;
      const count = (counts.get(category) ?? 0) + 1;
      counts.set(category, count);
      return count <= capacity;
    },
    async acquire(hash) {
      if (leases.has(hash)) return false;
      leases.add(hash);
      return true;
    },
    async cache(record) {
      cache.set(record.hash, structuredClone(record));
    },
    async cached(hash) {
      return structuredClone(cache.get(hash) ?? null);
    },
  };
}

export function careerFixture(store = memoryCareer(), config = observabilityConfig({})) {
  return (action, { params, body, store: analytics, retentionDays, signal, now }) =>
    careerRequest({ store, analytics, config, signal, retentionDays }, action, params, body, now);
}
