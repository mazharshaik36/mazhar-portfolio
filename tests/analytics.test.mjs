import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyticsConfig, analyticsHandler, dashboardShell } from '../server/analytics/http.ts';
import { checkSession, issueSession } from '../server/analytics/auth.ts';
import {
  batchSchema,
  describeAgent,
  geolocation,
  isRobot,
  parseFilters,
  trafficSource,
} from '../server/analytics/input.ts';
import { activityPage, csv, summarize } from '../server/analytics/report.ts';
import { dayMs, formatIst, istDate, istRange, istStart } from '../shared/analytics.ts';
import { activity, fixtureConfig, id, memoryStore, testPassword } from './analytics-fixtures.mjs';

const date = Date.parse('2026-12-08T13:12:15.421Z');
const host = 'https://portfolio.test';
const supportedUA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const payload = () => ({
  visitor: id(1000),
  session: id(2000),
  landing: 'experience',
  referring: 'external',
  referrer: 'linkedin.com',
  events: [{ id: id(1), type: 'page_view', section: 'experience' }],
});
const flags = { retentionDays: 90, trackingEnabled: true, excluded: false };

function setup(options = {}) {
  const store = memoryStore();
  let now = date;
  const handle = analyticsHandler({
    config: fixtureConfig,
    now: () => now,
    store: () => store,
    shell: async (sessionMs) =>
      dashboardShell(
        '<script type="module" crossorigin src="/assets/index-fixture.js"></script>',
        sessionMs
      ),
    ...options,
  });
  function call(
    action,
    { method = 'GET', body, cookie, path = '/api/analytics', headers = {} } = {}
  ) {
    return handle(
      new Request(`${host}${path}${action ? `?action=${action}` : ''}`, {
        method,
        headers: {
          'user-agent': supportedUA,
          'content-type': 'application/json',
          origin: host,
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        body:
          body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      })
    );
  }
  return {
    store,
    call,
    advance: (ms) => {
      now += ms;
    },
  };
}

async function signIn(call) {
  const response = await call('login', { method: 'POST', body: { password: testPassword } });
  assert.equal(response.status, 204);
  return response.headers.get('set-cookie');
}

test('keeps UTC server receipt and formats seconds and date boundaries in Asia/Kolkata', () => {
  assert.equal(formatIst(date), '08 Dec 2026, 06:42:15 PM IST');
  const midnight = Date.parse('2026-12-07T18:30:00Z');
  assert.equal(istDate(midnight - 1), '2026-12-07');
  assert.equal(istDate(midnight), '2026-12-08');
  assert.equal(istStart('2026-12-08'), midnight);
  assert.ok(Number.isNaN(istStart('2026-02-30')));
  assert.deepEqual(istRange(date, 'today'), [midnight, midnight + dayMs]);
  assert.deepEqual(istRange(date, 'yesterday'), [midnight - dayMs, midnight]);
  assert.deepEqual(istRange(date, '7d'), [midnight - 6 * dayMs, midnight + dayMs]);
  assert.deepEqual(istRange(date, '24h'), [date - dayMs, date + 1]);
  assert.deepEqual(istRange(date, 'custom', '2026-12-07', '2026-12-08'), [
    midnight - dayMs,
    midnight + dayMs,
  ]);
  const first = istStart('2026-12-01');
  const last = istStart('2026-12-31');
  assert.deepEqual(istRange(last, '30d'), [first + dayMs, last + dayMs]);
});

test('validates payload shapes and derives allowlisted traffic, browser and trusted geo categories', () => {
  const batch = payload();
  assert.ok(batchSchema.safeParse(batch).success);
  assert.equal(trafficSource(batch), 'Social');
  assert.equal(trafficSource({ ...batch, utmMedium: 'email' }), 'Campaign');
  assert.equal(trafficSource({ ...batch, referring: 'direct', referrer: undefined }), 'Direct');
  assert.equal(trafficSource({ ...batch, referring: 'external', referrer: undefined }), 'Referral');
  assert.equal(trafficSource({ ...batch, referring: 'internal', referrer: undefined }), 'Unknown');
  for (const altered of [
    { ...batch, timestamp: 0 },
    { ...batch, visitor: 'email@example.com' },
    { ...batch, utmCampaign: 'email@example.com' },
    { ...batch, referrer: 'private.example.com' },
    { ...batch, events: [{ ...batch.events[0], type: 'unknown' }] },
    { ...batch, events: [{ ...batch.events[0], seconds: 34 }] },
    { ...batch, events: [{ ...batch.events[0], type: 'engagement', seconds: 76 }] },
    { ...batch, events: [{ ...batch.events[0], type: 'project_viewed' }] },
    { ...batch, events: Array.from({ length: 13 }, () => batch.events[0]) },
  ])
    assert.equal(batchSchema.safeParse(altered).success, false);
  assert.deepEqual(describeAgent(supportedUA), {
    device: 'Mobile',
    os: 'Android',
    browser: 'Chrome',
  });
  assert.deepEqual(describeAgent('generic'), {
    device: 'Unknown',
    os: undefined,
    browser: undefined,
  });
  const request = new Request(host, {
    headers: {
      'x-vercel-ip-city': 'Bengaluru',
      'x-vercel-ip-country': 'IN',
      'x-vercel-ip-country-region': 'KA',
    },
  });
  assert.deepEqual(geolocation(request, false), {});
  assert.deepEqual(geolocation(request, true), { city: 'Bengaluru', region: 'KA', country: 'IN' });
  assert.ok(isRobot(new Request(host, { headers: { 'user-agent': 'Googlebot/2.1' } })));
  assert.ok(
    isRobot(
      new Request(host, { headers: { 'user-agent': supportedUA, 'sec-purpose': 'prefetch' } })
    )
  );
});

test('enforces server-side authentication, no-store, password verification, CSRF, expiration and logout', async () => {
  const { call, advance } = setup();
  const login = await call(null, { path: '/admin/analytics' });
  assert.equal(login.status, 401);
  assert.match(await login.text(), /Admin password/);
  for (const action of ['summary', 'events', 'export']) {
    const response = await call(action);
    assert.equal(response.status, 401);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
  assert.equal(
    (await call('login', { method: 'POST', headers: { origin: 'https://other.test' } })).status,
    403
  );
  assert.equal((await call('login', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  const cookie = await signIn(call);
  for (const name of [
    '__Host-portfolio_analytics_admin=',
    'HttpOnly',
    'SameSite=Strict',
    'Secure',
    'Max-Age=28800',
  ]) {
    assert.ok(cookie.includes(name));
  }
  const dashboard = await call(null, { path: '/admin/analytics', cookie });
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.headers.get('x-robots-tag'), /noindex/);
  assert.match(await dashboard.text(), /index-fixture\.js/);
  assert.equal((await call('summary', { cookie })).status, 200);
  assert.equal((await call('summary', { cookie: cookie.replace(/=./, '=!') })).status, 401);
  assert.equal(
    (await call('logout', { method: 'POST', cookie, headers: { 'sec-fetch-site': 'same-site' } }))
      .status,
    403
  );
  const logout = await call('logout', { method: 'POST', cookie });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await call('events', { cookie })).status, 401);
  const expiring = await signIn(call);
  advance(8 * 60 * 60_000);
  assert.equal((await call('events', { cookie: expiring })).status, 401);
  const { token, key } = issueSession(fixtureConfig.secret, date);
  assert.equal(checkSession(token, fixtureConfig.secret, date), key);
  assert.equal(checkSession(token, '45'.repeat(32), date), undefined);
});

test('rejects repeated login attempts and fails closed without authentication configuration', async () => {
  const { call } = setup();
  for (let i = 0; i < 6; i++) {
    assert.equal(
      (await call('login', { method: 'POST', body: { password: 'wrong' } })).status,
      401
    );
  }
  assert.equal(
    (await call('login', { method: 'POST', body: { password: testPassword } })).status,
    429
  );
  const missing = setup({ config: analyticsConfig({}) });
  assert.equal((await missing.call(null, { path: '/admin/analytics' })).status, 503);
  assert.equal((await missing.call('events')).status, 401);
  assert.equal(
    (
      await missing.call('track', {
        method: 'POST',
        body: payload(),
        cookie: 'portfolio_analytics_consent=yes',
      })
    ).status,
    204
  );
  assert.equal(missing.store.records.size, 0);
  assert.equal(
    analyticsConfig({ VERCEL: '1', VERCEL_ENV: 'preview', ANALYTICS_ENABLED: 'true' }).enabled,
    false
  );
  assert.equal(analyticsConfig({ ANALYTICS_RETENTION_DAYS: '12' }).retentionDays, 12);
  assert.equal(analyticsConfig({ ANALYTICS_RETENTION_DAYS: '120' }).retentionDays, 90);
});

test('consent, GPC, bots and owner/admin exclusion prevent writes; ingestion is authoritative and idempotent', async () => {
  const { call, store, advance } = setup();
  const consent = 'portfolio_analytics_consent=yes';
  const body = payload();
  for (const options of [
    {},
    { cookie: consent, headers: { 'sec-gpc': '1' } },
    { cookie: consent, headers: { 'user-agent': 'Googlebot' } },
    { cookie: 'portfolio_analytics_consent=no' },
    { cookie: `${consent}; portfolio_analytics_excluded=yes` },
  ])
    assert.equal((await call('track', { method: 'POST', body, ...options })).status, 204);
  assert.equal(store.records.size, 0);
  const admin = (await signIn(call)).split(';')[0];
  assert.equal(
    (await call('track', { method: 'POST', body, cookie: `${consent}; ${admin}` })).status,
    204
  );
  assert.equal(store.records.size, 0);
  const off = await call('preference', { method: 'POST', body: { excluded: true }, cookie: admin });
  assert.match(off.headers.get('set-cookie'), /^portfolio_analytics_excluded=yes/);
  const on = await call('preference', { method: 'POST', body: { excluded: false }, cookie: admin });
  assert.match(on.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal(
    (
      await call('track', {
        method: 'POST',
        body,
        cookie: consent,
        headers: { origin: 'https://other.test' },
      })
    ).status,
    403
  );
  assert.equal(
    (await call('track', { method: 'POST', body: 'x'.repeat(8193), cookie: consent })).status,
    413
  );
  assert.equal((await call('track', { method: 'POST', body: '{', cookie: consent })).status, 400);
  assert.equal(
    (
      await call('track', {
        method: 'POST',
        body,
        cookie: consent,
        headers: { 'content-type': 'text/plain' },
      })
    ).status,
    415
  );
  assert.equal((await call('track', { method: 'POST', body, cookie: consent })).status, 204);
  advance(1000);
  assert.equal((await call('track', { method: 'POST', body, cookie: consent })).status, 204);
  assert.equal(store.records.size, 1);
  const { event } = store.records.get(id(1));
  assert.equal(event.timestamp, date);
  assert.equal(event.visitor, body.visitor);
  assert.equal(event.session, body.session);
  assert.equal(event.visitorType, 'First-time');
  assert.equal(event.source, 'Social');
  assert.equal(event.browser, 'Chrome');
  assert.equal(event.city, undefined);
  assert.ok(!('ip' in event || 'agent' in event));
  body.session = id(2001);
  body.events[0].id = id(2);
  assert.equal((await call('track', { method: 'POST', body, cookie: consent })).status, 204);
  assert.equal(store.records.get(id(2)).event.visitorType, 'Returning');
});

test('computes range, engagement and source metrics, keyset pagination, session details and safe CSV', async () => {
  const store = memoryStore();
  const midnight = istStart('2026-12-08');
  await store.track([
    activity({ id: id(1), timestamp: midnight - 1 }),
    activity({ id: id(2), timestamp: midnight + 1, session: id(2001), source: 'Social' }),
    activity({
      id: id(3),
      timestamp: midnight + 2,
      session: id(2001),
      type: 'engagement',
      seconds: 48,
      source: 'Social',
    }),
    activity({
      id: id(4),
      timestamp: midnight + 3,
      session: id(2001),
      type: 'resume_download_click',
      source: 'Social',
    }),
    activity({
      id: id(5),
      timestamp: midnight + 4,
      session: id(2001),
      type: 'contact_clicked',
      source: 'Social',
    }),
    activity({
      id: id(6),
      timestamp: midnight + 5,
      session: id(2001),
      type: 'semantic_search_started',
      source: 'Social',
    }),
  ]);
  const params = new URLSearchParams('range=today&country=IN&q=hyderabad');
  const filters = parseFilters(params, date);
  const summary = await summarize(store, filters, date, flags);
  assert.deepEqual(summary.counts, {
    visitors: 1,
    sessions: 1,
    pageViews: 1,
    today: 1,
    yesterday: 1,
    sevenDays: 1,
    thirtyDays: 1,
    returning: 1,
    averageEngagementSeconds: 48,
    resumeClicks: 1,
    contactInteractions: 1,
    aiInteractions: 1,
  });
  assert.deepEqual(summary.charts.traffic, [['Social', 1]]);
  assert.deepEqual(summary.charts.hourly[0], ['00:00', 1]);
  const response = await activityPage(store, filters, date, 90, 2);
  assert.deepEqual(
    response.events.map((event) => event.id),
    [id(6), id(5)]
  );
  const next = await activityPage(store, { ...filters, cursor: response.next }, date, 90, 3);
  assert.deepEqual(
    next.events.map((event) => event.id),
    [id(4), id(3), id(2)]
  );
  assert.equal(next.next, null);
  const journey = await activityPage(store, { ...filters, session: id(2001) }, date, 90);
  assert.deepEqual(
    journey.events.map((event) => event.id),
    [id(2), id(3), id(4), id(5), id(6)]
  );
  const old = await activityPage(store, { ...filters, start: 0 }, date + 91 * dayMs, 90);
  assert.equal(old.events.length, 0);
  assert.equal(
    parseFilters(new URLSearchParams('range=custom&from=2026-09-08&to=2026-12-08'), date),
    undefined
  );
  assert.equal(
    parseFilters(new URLSearchParams('range=custom&from=2026-12-08&to=2026-12-07'), date),
    undefined
  );
  const result = csv(
    [
      {
        ...response.events[0],
        city: '  =HYPERLINK("x")',
        region: 'a,"b"',
        utmCampaign: '＋formula',
        utmSource: '\t@formula',
      },
    ],
    true
  );
  assert.match(result, /^"Timestamp IST","Timestamp UTC"/);
  assert.match(result, /"'  =HYPERLINK\(""x""\)"/);
  assert.match(result, /"a,""b"""/);
  assert.match(result, /"'＋formula"/);
  assert.match(result, /"'\t@formula"/);
});

test('returns a private generic failure when Redis is unavailable', async () => {
  const { call } = setup({
    store: () => {
      throw new Error('redis-secret-value');
    },
  });
  const response = await call('track', {
    method: 'POST',
    body: payload(),
    cookie: 'portfolio_analytics_consent=yes',
  });
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /redis-secret-value/);
  assert.match(response.headers.get('cache-control'), /no-store/);
});

test('production defaults on and an explicit false, previews and missing Redis settings disable collection', () => {
  const env = {
    VERCEL: '1',
    VERCEL_ENV: 'production',
    UPSTASH_REDIS_REST_URL: 'https://redis.example.test',
    UPSTASH_REDIS_REST_TOKEN: 'fixture-token',
  };
  for (const value of [undefined, '', 'true', '1']) {
    assert.equal(analyticsConfig({ ...env, ANALYTICS_ENABLED: value }).enabled, true);
  }
  assert.equal(analyticsConfig({ ...env, ANALYTICS_ENABLED: 'false' }).enabled, false);
  assert.equal(analyticsConfig({ ...env, ANALYTICS_ENABLED: ' FALSE ' }).enabled, false);
  assert.equal(analyticsConfig({ ...env, VERCEL_ENV: 'preview' }).enabled, false);
  assert.equal(analyticsConfig({ ...env, VERCEL: undefined }).enabled, false);
  assert.equal(analyticsConfig({ ...env, UPSTASH_REDIS_REST_TOKEN: undefined }).enabled, false);
});

test('the public policy and ingestion enforce region rules, saved preferences, GPC and owner/admin exclusions', async () => {
  const { call, store } = setup({ config: { ...fixtureConfig, deployed: true } });
  const geo = (country) => ({ 'x-vercel-ip-country': country });
  async function policy(headers = {}, cookie) {
    const response = await call('policy', { headers, cookie });
    assert.match(response.headers.get('cache-control'), /no-store/);
    return (await response.json()).policy;
  }

  for (const country of ['AU', 'IN', 'NZ', 'US'])
    assert.equal(await policy(geo(country)), 'default-on');
  for (const country of ['DE', 'GB', 'CA', 'XX', 'us']) {
    assert.equal(await policy(geo(country)), 'consent-required');
  }
  assert.equal(await policy(), 'consent-required');
  assert.equal(await policy({ ...geo('US'), 'sec-gpc': '1' }), 'excluded');
  assert.equal(await policy({ ...geo('US'), 'user-agent': 'Googlebot' }), 'excluded');
  assert.equal(await policy(geo('US'), 'portfolio_analytics_excluded=yes'), 'excluded');
  const admin = (await signIn(call)).split(';')[0];
  assert.equal(await policy(geo('US'), admin), 'excluded');

  const body = payload();
  for (const options of [
    {},
    { headers: geo('DE') },
    { headers: geo('US'), cookie: 'portfolio_analytics_consent=no' },
    { headers: { ...geo('US'), 'sec-gpc': '1' }, cookie: 'portfolio_analytics_consent=yes' },
    { headers: geo('US'), cookie: 'portfolio_analytics_excluded=yes' },
    { headers: geo('US'), cookie: admin },
  ])
    assert.equal((await call('track', { method: 'POST', body, ...options })).status, 204);
  assert.equal(store.records.size, 0);

  for (let i = 0; i < 2; i++) {
    assert.equal((await call('track', { method: 'POST', body, headers: geo('US') })).status, 204);
  }
  assert.equal(store.records.size, 1);
  body.events[0].id = id(2);
  assert.equal(
    (
      await call('track', {
        method: 'POST',
        body,
        headers: geo('DE'),
        cookie: 'portfolio_analytics_consent=yes',
      })
    ).status,
    204
  );
  assert.equal(store.records.size, 2);

  const disabled = setup({ config: { ...fixtureConfig, deployed: true, enabled: false } });
  assert.deepEqual(await (await disabled.call('policy', { headers: geo('US') })).json(), {
    policy: 'disabled',
  });
  await disabled.call('track', {
    method: 'POST',
    body,
    headers: geo('US'),
    cookie: 'portfolio_analytics_consent=yes',
  });
  assert.equal(disabled.store.records.size, 0);
  assert.deepEqual(await (await setup().call('policy', { headers: geo('US') })).json(), {
    policy: 'consent-required',
  });
});

test('India switches to prior consent at the consent provisions’ scheduled commencement', async () => {
  let now = Date.parse('2027-05-13T00:00:00+05:30') - 1;
  const { call } = setup({ config: { ...fixtureConfig, deployed: true }, now: () => now });
  const headers = { 'x-vercel-ip-country': 'IN' };
  assert.deepEqual(await (await call('policy', { headers })).json(), { policy: 'default-on' });
  now++;
  assert.deepEqual(await (await call('policy', { headers })).json(), {
    policy: 'consent-required',
  });
});

test('numbered API pagination validates request bounds and clamps after retention', async () => {
  const { call, store, advance } = setup({ config: { ...fixtureConfig, retentionDays: 1 } });
  const cookie = (await signIn(call)).split(';')[0];
  const read = (query = '') => call('events' + query, { cookie });
  const empty = await (await read()).json();
  assert.deepEqual(empty, {
    events: [],
    next: null,
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
    asOf: date,
  });
  for (let i = 0; i < 248; i++) {
    await store.track([
      activity({
        id: id(5000 + i),
        timestamp: date - (i < 200 ? 60_000 : 0),
        country: i % 2 === 0 ? 'IN' : 'GB',
        city: i % 2 === 0 ? 'Hyderabad' : 'London',
      }),
    ]);
  }
  const first = await (await read('&page=1')).json();
  assert.equal(first.pageSize, 10);
  assert.equal(first.events.length, 10);
  assert.equal(first.totalPages, 25);
  assert.equal(first.totalRecords, 248);
  const second = await (await read('&page=2&asOf=' + first.asOf)).json();
  for (const row of second.events) assert.ok(!first.events.some(({ id }) => id === row.id));
  const filtered = await (await read('&page=9&pageSize=25&country=GB&q=london')).json();
  assert.equal(filtered.totalRecords, 124);
  assert.equal(filtered.page, 5);
  assert.equal(filtered.events.length, 24);
  const bounded = await (await read('&pageSize=101')).json();
  assert.equal(bounded.pageSize, 100);
  assert.equal(bounded.events.length, 100);
  for (const param of [
    'page=-1',
    'page=0',
    'page=1.5',
    'pageSize=weird',
    'pageSize=0',
    'pageSize=1e2',
    'page=999999999999',
  ]) {
    assert.equal((await read('&' + param)).status, 400);
  }
  advance(dayMs - 30_000);
  const retained = await (await read('&page=25&asOf=' + first.asOf)).json();
  // A new sign-in is required after eight hours.
  assert.equal(retained.error, 'Authentication required.');
  const renewed = (await signIn(call)).split(';')[0];
  const clamped = await (
    await call('events&page=25&asOf=' + first.asOf, { cookie: renewed })
  ).json();
  assert.equal(clamped.page, 5);
  assert.equal(clamped.totalRecords, 48);
  assert.equal(clamped.events.length, 8);
});

test('numbered pagination handles a Redis read failure without leaking details', async () => {
  const store = memoryStore();
  store.numberedPage = async () => {
    throw new Error('internal storage failure');
  };
  const { call } = setup({ store: () => store });
  const cookie = (await signIn(call)).split(';')[0];
  const response = await call('events&page=1&pageSize=10', { cookie });
  assert.equal(response.status, 503);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await response.text(), /internal storage failure/);
});
