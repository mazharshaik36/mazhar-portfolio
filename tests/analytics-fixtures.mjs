import { createPasswordHash } from '../server/analytics/password.ts';

export const testPassword = 'fixture-password-for-browser-tests';
export const fixtureConfig = {
  passwordHash: await createPasswordHash(testPassword),
  secret: '12'.repeat(32),
  enabled: true,
  deployed: false,
  retentionDays: 90,
};

export function memoryStore({ loginLimit = 6 } = {}) {
  const records = new Map();
  const visitors = new Map();
  const sessions = new Set();
  const campaigns = new Map();
  const cache = new Map();
  const locks = new Map();
  let loginAttempts = 0;
  return {
    records,
    async track(rows) {
      for (const [index, row] of rows.entries()) {
        if (records.has(row.id)) continue;
        if (!visitors.has(row.visitor)) visitors.set(row.visitor, row.session);
        const cursor = `${row.timestamp}:${String(index).padStart(2, '0')}:${row.id}`;
        records.set(row.id, {
          cursor,
          event: {
            ...row,
            visitorType: visitors.get(row.visitor) === row.session ? 'First-time' : 'Returning',
          },
        });
      }
      return true;
    },
    async *read({ start, end, cursor, session }) {
      const ordered = [...records.values()].sort((a, b) => b.cursor.localeCompare(a.cursor));
      if (session) ordered.reverse();
      for (const row of ordered) {
        if (row.event.timestamp < start || row.event.timestamp >= end) continue;
        if (session && row.event.session !== session) continue;
        if (cursor && (session ? row.cursor <= cursor : row.cursor >= cursor)) continue;
        yield row;
      }
    },
    async allowLogin() {
      return ++loginAttempts <= loginLimit;
    },
    async saveSession(key) {
      sessions.add(key);
    },
    async hasSession(key) {
      return sessions.has(key);
    },
    async removeSession(key) {
      sessions.delete(key);
    },
    async listCampaigns() {
      return [...campaigns.values()];
    },
    async campaign(id) {
      return campaigns.get(id) ?? null;
    },
    async writeCampaign(id, expected, campaign) {
      if ((campaigns.get(id)?.revision ?? 0) !== expected) return 'conflict';
      if (!campaigns.has(id) && campaigns.size >= 200) return 'capacity';
      if (campaign) campaigns.set(id, campaign);
      else campaigns.delete(id);
      return 'ok';
    },
    async cacheRead(key) {
      const entry = cache.get(key);
      return entry && Date.now() < entry.expires ? entry.value : null;
    },
    async cacheWrite(key, value, seconds) {
      cache.set(key, { value, expires: Date.now() + seconds * 1000 });
    },
    async claimInsight(key, token) {
      if (locks.has(key)) return 'pending';
      locks.set(key, token);
      return 'ok';
    },
    async releaseInsight(key, token) {
      if (locks.get(key) === token) locks.delete(key);
    },
  };
}

export function id(sequence) {
  return `11111111-1111-4111-8111-${sequence.toString(16).padStart(12, '0')}`;
}

export function activity(overrides = {}) {
  return {
    id: id(1),
    visitor: id(1000),
    session: id(2000),
    timestamp: Date.parse('2026-12-08T13:12:15Z'),
    type: 'page_view',
    section: 'overview',
    landing: 'overview',
    source: 'Direct',
    device: 'Mobile',
    browser: 'Chrome',
    country: 'IN',
    city: 'Hyderabad',
    ...overrides,
  };
}
