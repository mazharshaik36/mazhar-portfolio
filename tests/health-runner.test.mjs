import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('runner reports real outcomes, retains unsubmitted observations and fails the job on a measured outage', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-monitor-test-'));
  const stateFile = join(directory, 'pending.json');
  const secret = randomBytes(32).toString('hex');
  const variables = {
    OBSERVABILITY_MONITOR_SECRET: secret,
    OBSERVABILITY_MONITOR_STATE_FILE: stateFile,
  };
  const previous = Object.fromEntries(
    Object.keys(variables).map((name) => [name, process.env[name]])
  );
  const exitCode = process.exitCode;
  Object.assign(process.env, variables);
  t.after(async () => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    process.exitCode = exitCode;
    await rm(directory, { recursive: true, force: true });
  });
  let now = Date.parse('2026-12-09T08:02:00Z');
  let canReport = false;
  let acknowledge = true;
  let frontendHealthy = false;
  const reports = [];
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'log', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://mazhar-portfolio-gamma.vercel.app/') {
      assert.equal(options.headers['Sec-GPC'], '1');
      return new Response('<html></html>', {
        headers: { 'Content-Type': 'text/html' },
        status: frontendHealthy ? 200 : 503,
      });
    }
    if (url === 'https://mazhar-portfolio-gamma.vercel.app/api/health') {
      return Response.json({ status: 'ok' });
    }
    assert.equal(url, 'https://mazhar-portfolio-gamma.vercel.app/api/health?action=report');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer ' + secret);
    reports.push(JSON.parse(options.body).checks);
    return Response.json({ accepted: canReport && acknowledge }, { status: canReport ? 200 : 503 });
  });

  await import('../scripts/check-health.mjs?spool');
  assert.equal(process.exitCode, 1);
  assert.deepEqual(JSON.parse(await readFile(stateFile, 'utf8')), reports[0]);
  assert.deepEqual(
    reports[0].map(({ target, ok }) => [target, ok]),
    [
      ['frontend', false],
      ['public-health', true],
    ]
  );
  process.exitCode = 0;
  canReport = true;
  now += 300_000;
  frontendHealthy = true;
  await import('../scripts/check-health.mjs?replay');
  assert.equal(process.exitCode, 0);
  assert.deepEqual(reports[1].slice(0, 2), reports[0]);
  assert.ok(reports[1].slice(2).every(({ ok }) => ok));
  assert.deepEqual(JSON.parse(await readFile(stateFile, 'utf8')), []);

  now += 300_000;
  frontendHealthy = false;
  await import('../scripts/check-health.mjs?failed-target');
  assert.equal(process.exitCode, 1);
  assert.equal(reports[2][0].ok, false);
  assert.deepEqual(JSON.parse(await readFile(stateFile, 'utf8')), []);
  assert.deepEqual(errors.mock.calls.at(-1).arguments, [
    'Submitted observations with a failed health check.',
  ]);

  process.exitCode = 0;
  now += 300_000;
  frontendHealthy = true;
  acknowledge = false;
  await import('../scripts/check-health.mjs?unacknowledged');
  assert.equal(process.exitCode, 1);
  assert.deepEqual(JSON.parse(await readFile(stateFile, 'utf8')), reports[3]);
});
