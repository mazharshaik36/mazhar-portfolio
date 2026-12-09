import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyticsHandler } from '../server/analytics/http.ts';
import { fixtureConfig, memoryStore, testPassword } from './analytics-fixtures.mjs';
import { checkInterval, hourMs, observabilityConfig } from '../server/observability/config.ts';
import { adminHealth, publicHealth } from '../server/observability/http.ts';
import {
  analyticsEndpoint,
  beginSpan,
  chooseTrace,
  currentTraceId,
  instrumentRequest,
  markRequest,
  operationSpan,
  providerError,
  requestClassification,
  usageMetadata,
} from '../server/observability/instrument.ts';
import {
  alertMessage,
  applySignals,
  deliverAlerts,
  evaluateSignals,
  incidentAction,
  queueTest,
} from '../server/observability/incidents.ts';
import {
  coverage,
  healthReport,
  latency,
  period,
  serviceStatus,
} from '../server/observability/report.ts';
import { compactState, histogram } from '../server/observability/store.ts';

const now = Date.parse('2026-12-09T08:05:01Z');
const cfg = observabilityConfig({});
const state = () => ({
  revision: 0,
  incidents: [],
  errors: {},
  alerts: [],
  settings: { ...cfg.defaults },
});
const host = 'https://fixture.test';

function cell(count, millis) {
  const bins = [...histogram, Infinity].map((_bound, index) =>
    index === [...histogram, Infinity].findIndex((limit) => millis <= limit) ? count : 0
  );
  return {
    count,
    sum: count * millis,
    min: millis,
    max: millis,
    bins,
    first: now - 60_000,
    last: now - 1000,
  };
}

test('classifies normalized HTTP outcomes and merges histogram percentile counts before computing quantiles', () => {
  assert.equal(analyticsEndpoint(new Request(host + '/api/analytics?action=health')), undefined);
  assert.equal(
    analyticsEndpoint(new Request(host + '/api/analytics?action=insights&secret=omitted')),
    'ai-insights'
  );
  assert.deepEqual(requestClassification(401), { outcome: 'expected', error: 'unauthorized' });
  assert.deepEqual(requestClassification(429), { outcome: 'expected', error: 'limited' });
  assert.deepEqual(requestClassification(200, 'quota', true), {
    outcome: 'degraded',
    error: 'quota',
  });
  assert.deepEqual(requestClassification(200, 'timeout'), { outcome: 'failure', error: 'timeout' });
  assert.equal(providerError(new Error('too many redis rate limit requests')), 'quota');
  assert.equal(providerError(new DOMException('fixture', 'TimeoutError')), 'timeout');
  const values = [cell(120, 50), cell(120, 100), cell(6, 800)];
  const result = latency(values);
  assert.equal(result.count, 246);
  assert.equal(result.p50, 100);
  assert.equal(result.p95, 100);
  assert.equal(result.p99, 800);
  assert.equal(result.min, 50);
  assert.equal(result.max, 800);
  assert.equal(latency([cell(4, 35)]).p50, null);
  const stats = period(
    [
      ['r|analytics-admin|GET|200|success|none', cell(8, 21)],
      ['r|analytics-admin|GET|401|expected|unauthorized', cell(3, 11)],
      ['r|analytics-admin|GET|503|failure|internal', cell(2, 80)],
    ],
    0,
    60_000
  );
  assert.equal(stats.availability, 0.8);
  assert.equal(stats.server, 2);
  assert.equal(stats.client, 3);
  assert.equal(stats.rpm, 13);
  assert.equal(period([], 0, 60_000).availability, null);
});

test('captures app span ancestry, filters sensitive data, completes streaming responses, and tolerates failed telemetry', async () => {
  const captures = [];
  const pending = [];
  const wrapped = instrumentRequest(
    async () => {
      const id = currentTraceId();
      assert.ok(id);
      await operationSpan('authentication', () =>
        Promise.all([
          operationSpan('analytics-aggregation', async () => {}),
          operationSpan('response-serialization', async () => {}),
        ])
      );
      const direct = beginSpan('gemini-generate', 'gemini', 'malformed private model');
      direct?.finish(
        'quota',
        undefined,
        usageMetadata({
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20, secret: 'ignore' },
        })
      );
      markRequest('quota', true);
      const body = new ReadableStream({
        start(writer) {
          writer.enqueue(new TextEncoder().encode('private-response'));
          writer.close();
        },
      });
      return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } });
    },
    () => 'portfolio-ai',
    {
      sample: 0,
      deployment: () => null,
      defer: (work) => pending.push(work),
      write: async (trace, sampled) => {
        captures.push({ trace, sampled });
        throw new Error('Redis unavailable');
      },
    }
  );
  const response = await wrapped(
    new Request(host + '/api/ai?secret=private-query', {
      method: 'POST',
      headers: { Cookie: 'private-cookie' },
    })
  );
  assert.match(response.headers.get('x-request-id'), /^[\da-f-]{36}$/);
  assert.equal(await response.text(), 'private-response');
  await Promise.all(pending);
  const { trace, sampled } = captures[0];
  assert.equal(trace.id, response.headers.get('x-request-id'));
  assert.equal(trace.outcome, 'degraded');
  assert.equal(sampled, true);
  const parent = trace.spans.find((span) => span.operation === 'authentication');
  assert.equal(parent.parent, trace.id);
  assert.equal(trace.spans.filter((span) => span.parent === parent.id).length, 2);
  assert.equal(trace.spans.find((span) => span.service === 'gemini').model, undefined);
  assert.ok(!JSON.stringify(trace).includes('private'));
  assert.equal(
    chooseTrace('success', 100, 0.1, () => 0.5),
    false
  );
  assert.equal(chooseTrace('success', 1_000, 0), true);
});

test('check coverage preserves gaps; stale data cannot indicate health or recover an incident', () => {
  const slot = Math.floor(now / checkInterval) * checkInterval;
  const observed = [0, 1, 2].map((offset) => ({
    target: 'frontend',
    at: slot - offset * checkInterval,
    ok: false,
    duration: 100,
  }));
  const results = coverage(observed, 'frontend', slot - 4 * checkInterval, slot + checkInterval);
  assert.deepEqual(results, { expected: 5, success: 0, failed: 3, missing: 2, availability: 0 });
  assert.equal(serviceStatus(undefined, now), 'Unknown');
  const sample = {
    at: now - 1000,
    latency: 100,
    successAt: null,
    failureAt: now - 1000,
    outcome: 'failure',
    error: 'network',
    fails: 3,
  };
  assert.equal(serviceStatus(sample, now), 'Unavailable');
  assert.equal(serviceStatus({ ...sample, error: 'quota' }, now), 'Degraded');
  assert.equal(serviceStatus(sample, now + hourMs), 'Unknown');
  assert.equal(serviceStatus(sample, now, false), 'Not configured');
  const incidents = state();
  const signals = evaluateSignals([], observed, cfg, now);
  applySignals(incidents, signals, cfg, now);
  applySignals(incidents, signals, cfg, now);
  assert.equal(incidents.incidents.length, 1);
  const incident = incidents.incidents[0];
  assert.equal(incident.status, 'open');
  assert.equal(incidentAction(incidents, incident.id, 'acknowledge', now + 100), true);
  applySignals(incidents, evaluateSignals([], [], cfg, now + hourMs), cfg, now + hourMs);
  assert.equal(incident.status, 'acknowledged');
  const checkTime = slot + 4 * checkInterval;
  const healthy = [0, 1].map((offset) => ({
    target: 'frontend',
    at: checkTime - offset * checkInterval,
    ok: true,
    duration: 50,
  }));
  applySignals(
    incidents,
    evaluateSignals([], healthy, cfg, checkTime + 1000),
    cfg,
    checkTime + 1000
  );
  assert.equal(incident.status, 'recovered');
  assert.equal(
    incidentAction(incidents, incident.id, 'resolve', checkTime + 1100, 'Verified recovery'),
    true
  );
  assert.equal(incident.notes, 'Verified recovery');
  const expired = compactState(incidents, cfg, now + 100 * 86_400_000);
  assert.equal(expired.incidents.length, 0);
});

test('stream cancellation propagates to the source and records a single cancelled request', async () => {
  const writes = [];
  const pending = [];
  let reason;
  const wrapped = instrumentRequest(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([42]));
          },
          cancel(cause) {
            reason = cause;
          },
        }),
        { headers: { 'Content-Type': 'application/x-ndjson' } }
      ),
    () => 'portfolio-ai',
    {
      sample: 1,
      deployment: () => null,
      defer: (work) => pending.push(work),
      write: async (trace) => writes.push(trace),
    }
  );
  const response = await wrapped(new Request(host + '/api/ai', { method: 'POST' }));
  const reader = response.body.getReader();
  assert.deepEqual((await reader.read()).value, new Uint8Array([42]));
  assert.equal(writes.length, 0);
  await reader.cancel('browser disconnected');
  await Promise.all(pending);
  assert.equal(reason, 'browser disconnected');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].outcome, 'cancelled');
  assert.equal(writes[0].error, 'cancelled');
});

test('sustained API incidents use eligible observations from the affected endpoint and recover with two healthy hours', () => {
  const closed = Math.floor(now / hourMs) * hourMs;
  const healthy = {
    'r|campaigns|GET|200|success|none': cell(28, 150),
    'r|campaigns|GET|401|expected|unauthorized': cell(100, 1000),
    'r|analytics-admin|GET|200|success|none': cell(28, 120),
  };
  const failing = { ...healthy, 'r|campaigns|GET|503|failure|timeout': cell(2, 200) };
  const first = { at: closed - 2 * hourMs, cells: failing };
  const second = { at: closed - hourMs, cells: failing };
  const incidents = state();
  applySignals(
    incidents,
    evaluateSignals([first, { ...second, at: closed }], [], cfg, now),
    cfg,
    now
  );
  assert.deepEqual(incidents.incidents, []);
  applySignals(incidents, evaluateSignals([first, second], [], cfg, now), cfg, now);
  assert.equal(incidents.incidents.length, 1);
  const [incident] = incidents.incidents;
  assert.equal(incident.service, 'campaigns');
  assert.equal(incident.rule, 'api-error-rate:campaigns');
  assert.match(incident.evidence, /30 and 30 eligible requests.*6\.7% and 6\.7%/);
  const recoveredAt = now + 2 * hourMs;
  applySignals(
    incidents,
    evaluateSignals(
      [
        { at: closed, cells: healthy },
        { at: closed + hourMs, cells: healthy },
      ],
      [],
      cfg,
      recoveredAt
    ),
    cfg,
    recoveredAt
  );
  assert.equal(incident.status, 'recovered');
  assert.equal(incident.recoveredAt, recoveredAt);
});

test('Telegram confirmation, retries, cooldown, recovery and configuration are based on actual delivery responses', async () => {
  const status = state();
  const store = { edit: async (_now, update) => update(status) };
  let calls = 0;
  await deliverAlerts(store, cfg, now, () => {
    calls++;
  });
  assert.equal(calls, 0);
  const config = {
    ...cfg,
    alertsEnabled: true,
    telegram: { token: 'fixture-token', chat: 'fixture-chat' },
  };
  const signal = {
    rule: 'redis-errors',
    service: 'redis',
    severity: 'critical',
    issue: 'Redis failure',
    evidence: '5 of 10 calls',
    decision: 'bad',
    window: now,
  };
  applySignals(status, [signal], config, now);
  applySignals(status, [signal], config, now);
  assert.equal(status.alerts.length, 1);
  const first = status.alerts[0];
  await deliverAlerts(store, config, now + 1, async () => {
    calls++;
    return new Response(null, { status: 503 });
  });
  assert.equal(first.status, 'pending');
  await deliverAlerts(store, config, now + 2, async () => {
    calls++;
  });
  assert.equal(calls, 1);
  await deliverAlerts(store, config, now + 130_000, async (url, init) => {
    assert.match(url, /^https:\/\/api\.telegram\.org\//);
    assert.match(JSON.parse(init.body).text, /Redis failure/);
    assert.ok(!JSON.parse(init.body).text.includes('fixture-token'));
    return Response.json({ ok: true });
  });
  assert.equal(first.status, 'delivered');
  const recoveryAt = now + 4 * 60_000;
  applySignals(status, [{ ...signal, decision: 'good', window: recoveryAt }], config, recoveryAt);
  assert.match(alertMessage(status.alerts[1], status.incidents[0]), /Service recovered/);
  assert.ok(queueTest(status, now + 1));
  assert.equal(queueTest(status, now + 1000), false);
  const reopenedAt = recoveryAt + 60_000;
  applySignals(status, [{ ...signal, window: reopenedAt }], config, reopenedAt);
  assert.equal(status.incidents.length, 2);
  assert.equal(status.alerts.filter(({ kind }) => kind === 'opened').length, 1);

  const failures = state();
  assert.ok(queueTest(failures, now));
  const retryStore = { edit: async (_time, update) => update(failures) };
  let sends = 0;
  for (const offset of [0, 119_999, 120_000, 719_999, 720_000, 1_440_000]) {
    await deliverAlerts(retryStore, config, now + offset, async () => {
      sends++;
      return new Response(null, { status: 503 });
    });
  }
  assert.equal(sends, 3);
  assert.equal(failures.alerts[0].status, 'failed');
  assert.equal(failures.alerts[0].attempts, 3);
});

test('authenticated health endpoints fail closed and public liveness reveals no configuration', async () => {
  const telemetry = {
    buckets: async () => [],
    checks: async () => [],
    observations: async () => ({}),
    deployments: async () => [],
    state: async () => state(),
    traces: async () => [],
    edit: async (_now, update) => update(state()),
  };
  const create = (config) =>
    analyticsHandler({
      config,
      store: () => memory,
      shell: async () => '',
      health: adminHealth(cfg, () => telemetry),
      now: () => now,
    });
  const memory = memoryStore();
  const handler = create(fixtureConfig);
  const call = (action, method = 'GET', cookie, origin = host, body) =>
    handler(
      new Request(host + '/api/analytics?action=' + action, {
        method,
        headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
        body: body && JSON.stringify(body),
      })
    );
  assert.equal((await call('health')).status, 401);
  assert.equal(
    (await call('health-write', 'POST', undefined, host, { operation: 'telegram-test' })).status,
    401
  );
  const login = await call('login', 'POST', undefined, host, { password: testPassword });
  const cookie = login.headers.get('set-cookie');
  assert.equal(
    (
      await call('health-write', 'POST', cookie, 'https://other.test', {
        operation: 'telegram-test',
      })
    ).status,
    403
  );
  assert.equal(
    (await call('health-write', 'POST', cookie, host, { operation: 'telegram-test' })).status,
    409
  );
  const read = await call('health');
  assert.match(read.headers.get('cache-control'), /no-store/);
  const protectedResponse = await call('health', 'GET', cookie);
  assert.equal(protectedResponse.status, 200);
  const body = await protectedResponse.json();
  assert.equal(body.metrics.availability, null);
  assert.equal(body.status, 'Unknown');
  const report = await healthReport(telemetry, cfg, now, 1, {});
  assert.equal(report.objectives.checkedAvailability.observed, null);
  const publicApi = publicHealth(cfg, () => {
    throw new Error('must not access storage');
  });
  assert.deepEqual(await (await publicApi(new Request(host + '/api/health'))).json(), {
    status: 'ok',
  });
  assert.equal(
    (await publicApi(new Request(host + '/api/health?action=report', { method: 'POST' }))).status,
    401
  );
  const unavailable = create({ ...fixtureConfig, secret: '' });
  assert.equal(
    (await unavailable(new Request(host + '/api/analytics?action=health', { headers: { cookie } })))
      .status,
    401
  );
});
