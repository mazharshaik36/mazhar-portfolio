import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyticsHandler } from '../server/analytics/http.ts';
import { parseFilters } from '../server/analytics/input.ts';
import {
  cachedReport,
  intelligenceReport,
  sessionRecords,
  sessionProgress,
} from '../server/analytics/intelligence.ts';
import { generateInsights, sanitizedInsights } from '../server/analytics/insights.ts';
import { campaignUrl } from '../shared/intelligence.ts';
import { activity, fixtureConfig, id, memoryStore, testPassword } from './analytics-fixtures.mjs';

const now = Date.parse('2026-12-08T01:00:00Z');
const midnight = Date.parse('2026-12-07T18:30:00Z');
const filters = parseFilters(new URLSearchParams({ range: 'today' }), now);
const flags = { retentionDays: 90, excluded: false, trackingEnabled: true };

function event(sequence, type, fields = {}) {
  return activity({ id: id(sequence), type, timestamp: midnight + sequence, ...fields });
}

test('session starts, ordered funnels, unique feature participation, heartbeat deduplication and caps', async () => {
  const store = memoryStore();
  const before = event(100, 'session_started', { timestamp: midnight - 1 });
  const earlyContact = event(2, 'contact_clicked');
  const sequence = [
    event(1, 'page_view'),
    earlyContact,
    event(3, 'section_viewed', { section: 'experience' }),
    event(4, 'section_viewed', { section: 'expertise' }),
    event(5, 'project_viewed', { section: 'projects', project: 'allen-next' }),
    event(6, 'case_study_opened', { section: 'projects', project: 'allen-next' }),
    event(7, 'resume_viewed'),
    event(8, 'resume_download_click'),
    event(9, 'ai_interaction'),
    event(10, 'role_fit_started'),
  ];
  assert.equal(sessionProgress(sequence), 4);
  assert.equal(sessionProgress([...sequence, event(11, 'email_clicked')]), 5);
  for (const row of [
    before,
    ...sequence,
    event(11, 'email_clicked'),
    event(12, 'engagement', { seconds: 60 }),
    event(12, 'engagement', { seconds: 60 }),
    event(13, 'contact_clicked', { session: id(333), visitor: id(444) }),
  ])
    await store.track([row]);
  const sessions = await sessionRecords(store, filters, midnight - 1000);
  assert.equal(sessions.length, 2);
  assert.equal(sessions[0].startedAt, null);
  assert.equal(sessions[0].score, 30);
  assert.equal(sessions[1].startedAt, midnight - 1);
  assert.equal(sessions[1].activeSeconds, 60);
  assert.equal(sessions[1].score, 100);
  const report = await intelligenceReport(store, filters, now, flags);
  assert.deepEqual(report.funnel, [1, 1, 1, 1, 1]);
  assert.equal(report.features.find(([label]) => label === 'Contact')[1], 2);
  assert.equal(report.counts.averageEngagementSeconds, 30);
  assert.equal(report.charts.cases[0][0], 'Allen NEXT');
  assert.equal(report.trend.granularity, 'hourly');
  assert.equal(report.trend.points[0][0], '2026-12-08 00:00');
  assert.deepEqual(report.previous, {});
  const empty = await intelligenceReport(memoryStore(), filters, now, flags);
  assert.deepEqual(empty.funnel, [0, 0, 0, 0, 0]);
  assert.equal(empty.sources.length, 0);
});

test('new actions authenticate, bound pagination, hide heartbeats and preserve campaign history', async () => {
  const store = memoryStore();
  const host = 'https://portfolio.test';
  const handle = analyticsHandler({
    config: fixtureConfig,
    store: () => store,
    shell: async () => '',
    now: () => now,
  });
  function call(action, method = 'GET', body, cookie = '', origin = host) {
    return handle(
      new Request(host + '/api/analytics?action=' + action, {
        method,
        body: body ? JSON.stringify(body) : undefined,
        headers: {
          origin,
          cookie,
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 Chrome/120.0',
        },
      })
    );
  }
  for (const action of [
    'report',
    'sessions',
    'engaged',
    'settings',
    'campaigns',
    'campaign-export',
  ])
    assert.equal((await call(action)).status, 401);
  for (const action of ['campaign-write', 'insights'])
    assert.equal((await call(action, 'POST', {})).status, 401);
  const login = await call('login', 'POST', { password: testPassword });
  const cookie = login.headers.get('set-cookie');
  const saved = {
    id: id(99),
    name: '=Campaign',
    description: 'private-only@example.test',
    source: 'naukri',
    medium: 'profile',
    identifier: 'job-search',
    destination: 'projects',
  };
  const mutation = { operation: 'save', revision: 0, data: saved };
  assert.equal(
    (await call('campaign-write', 'POST', mutation, cookie, 'https://outside.test')).status,
    403
  );
  assert.equal(
    (
      await call(
        'campaign-write',
        'POST',
        { ...mutation, data: { ...saved, content: 'name@example.test' } },
        cookie
      )
    ).status,
    400
  );
  const created = await call('campaign-write', 'POST', mutation, cookie);
  assert.equal(created.status, 200);
  assert.equal((await created.json()).revision, 1);
  assert.equal((await call('campaign-write', 'POST', mutation, cookie)).status, 409);
  assert.equal(new URL(campaignUrl(saved, host)).hash, '#projects');
  assert.ok(!campaignUrl(saved, host).includes('private-only'));
  const landing = {
    visitor: id(1000),
    session: id(2000),
    landing: 'projects',
    referring: 'direct',
    campaignId: saved.id,
    utmSource: 'naukri',
    utmMedium: 'profile',
    utmCampaign: 'job-search',
    events: [{ id: id(80), type: 'page_view', section: 'projects' }],
  };
  assert.equal(
    (await call('track', 'POST', landing, 'portfolio_analytics_consent=yes')).status,
    204
  );
  assert.equal(store.records.get(id(80)).event.campaignId, saved.id);
  assert.equal(store.records.get(id(80)).event.source, 'Campaign');
  const fakeLanding = {
    ...landing,
    campaignId: id(88),
    events: [{ id: id(81), type: 'page_view', section: 'projects' }],
  };
  await call('track', 'POST', fakeLanding, 'portfolio_analytics_consent=yes');
  assert.equal(store.records.get(id(81)).event.campaignId, undefined);
  await store.track([
    event(82, 'engagement', {
      seconds: 45,
      timestamp: now,
      campaignId: saved.id,
      source: 'Campaign',
    }),
  ]);
  const events = await (
    await call('events&heartbeats=hide&pageSize=1000', 'GET', null, cookie)
  ).json();
  assert.equal(events.pageSize, 100);
  assert.equal(events.totalRecords, 2);
  const archived = await call(
    'campaign-write',
    'POST',
    { operation: 'archive', id: saved.id, revision: 1, archived: true },
    cookie
  );
  assert.equal(archived.status, 200);
  const campaigns = await (await call('campaigns&status=archived', 'GET', null, cookie)).json();
  assert.equal(campaigns.records[0].metrics.sessions, 1);
  assert.equal(campaigns.records[0].metrics.pageViews, 2);
  const csv = await (await call('campaign-export&status=all', 'GET', null, cookie)).text();
  assert.ok(csv.includes("'=Campaign"));
  assert.ok(!csv.includes('private-only'));
  assert.equal(
    (
      await call(
        'campaign-write',
        'POST',
        { operation: 'delete', id: saved.id, revision: 2 },
        cookie
      )
    ).status,
    200
  );
  assert.equal(store.records.get(id(80)).event.campaignId, saved.id);
});

test('insights sanitize aggregates, enforce minimum sample and share a generation lease', async () => {
  const store = memoryStore();
  for (let i = 1; i <= 22; i++) {
    await store.track([
      event(i, 'page_view', {
        visitor: id(1000 + i),
        session: id(2000 + i),
        source: i === 1 ? 'Campaign' : 'Direct',
        device: i < 3 ? 'Mobile' : 'Desktop',
        city: 'Private City',
        utmCampaign: 'private-person@example.test',
      }),
    ]);
  }
  const report = await cachedReport(store, filters, now, flags);
  const sanitized = sanitizedInsights(report);
  assert.equal(sanitized.sessions, 22);
  assert.equal(sanitized.devices.length, 0);
  assert.ok(!JSON.stringify(sanitized).includes('Private City'));
  assert.ok(!JSON.stringify(sanitized).includes(id(2001)));
  let calls = 0;
  const off = await generateInsights(
    store,
    report,
    'today',
    30,
    false,
    now,
    new AbortController().signal,
    async () => {
      calls++;
    }
  );
  assert.equal(off.status, 'insufficient');
  assert.equal(calls, 0);
  const waiting = Promise.withResolvers();
  const started = Promise.withResolvers();
  const model = async (_prompt, input) => {
    calls++;
    assert.ok(!JSON.stringify(input).includes('private-person'));
    started.resolve();
    await waiting.promise;
    return { observations: ['funnel'], recommendations: ['project-navigation'] };
  };
  const run = (regenerate, modelOverride = model) =>
    generateInsights(
      store,
      report,
      'today',
      20,
      regenerate,
      now,
      new AbortController().signal,
      modelOverride
    );
  const first = run(false);
  await started.promise;
  assert.equal(await run(true), 'pending');
  waiting.resolve();
  assert.equal((await first).status, 'gemini');
  assert.equal((await run(false)).cached, true);
  assert.equal(calls, 1);
  assert.equal(
    (
      await run(true, async () => ({
        observations: ['identity'],
        recommendations: [],
        html: '<script>',
      }))
    ).status,
    'rules'
  );
});
