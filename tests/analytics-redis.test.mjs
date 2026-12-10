import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import { Redis } from '@upstash/redis';
import { createStore } from '../server/analytics/store.ts';
import { randomUUID } from 'node:crypto';
import { createObservabilityStore } from '../server/observability/store.ts';
import { deliverAlerts, evaluateIncidents } from '../server/observability/incidents.ts';
import { defaultSettings } from '../shared/career.ts';
import { publicHealth } from '../server/observability/http.ts';
import { healthReport } from '../server/observability/report.ts';
import {
  checkInterval,
  hourMs,
  observabilityConfig,
  tracesPerDay,
} from '../server/observability/config.ts';
import { dayMs } from '../shared/analytics.ts';
import { redisCareerStore } from '../server/career/store.ts';
import {
  applicationInput,
  updateApplication,
  writeApplication,
} from '../server/career/application.ts';
import { applicationFields, careerFixture } from './career-fixtures.mjs';
import { activity, id } from './analytics-fixtures.mjs';

const exec = promisify(execFile);
const serverBin = process.env.ANALYTICS_TEST_REDIS_BIN ?? 'redis-server';
const cliBin = process.env.ANALYTICS_TEST_REDIS_CLI ?? 'redis-cli';
const available = await exec(serverBin, ['--version']).then(
  () => true,
  () => false
);

async function collect(store, window) {
  return Array.fromAsync(store.read(window));
}

test(
  'Redis Lua atomically deduplicates, classifies sessions, pages, applies quotas and expires indexes',
  {
    skip: available
      ? false
      : 'Redis is not installed; set ANALYTICS_TEST_REDIS_BIN and ANALYTICS_TEST_REDIS_CLI.',
  },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'analytics-test-'));
    const socket = join(dir, 'db.sock');
    const process = spawn(
      serverBin,
      ['--port', '0', '--unixsocket', socket, '--save', '', '--appendonly', 'no', '--dir', dir],
      { stdio: 'ignore' }
    );
    t.after(async () => {
      process.kill();
      if (process.exitCode === null && process.signalCode === null) {
        await new Promise((resolve) => process.once('exit', resolve));
      }
      await rm(dir, { recursive: true, force: true });
    });
    async function command(args) {
      // Upstash REST represents HGETALL as alternating field/value pairs, as in RESP2.
      const { stdout } = await exec(cliBin, ['-s', socket, '--json', '-2', ...args.map(String)]);
      if (stdout.startsWith('error:')) return { error: stdout.trim() };
      return { result: JSON.parse(stdout) };
    }
    for (let i = 0; i < 100; i++) {
      if (
        await command(['PING']).then(
          () => true,
          () => false
        )
      )
        break;
      await setTimeout(25);
    }
    let pipelines = 0;
    const redis = new Redis(
      {
        request: ({ body, path }) => {
          if (path?.[0] !== 'pipeline') return command(body);
          pipelines++;
          return Promise.all(body.map(command));
        },
      },
      { automaticDeserialization: false, enableAutoPipelining: false }
    );
    const store = createStore(redis, 'isolated-test');
    const timestamp = Date.now();
    const config = observabilityConfig({});
    const health = createObservabilityStore(redis, config, 'isolated-observability');
    const trace = (index) => ({
      id: randomUUID(),
      at: timestamp + index,
      endpoint: 'portfolio-ai',
      method: 'POST',
      status: 200,
      duration: 95,
      outcome: 'success',
      error: 'none',
      fallback: false,
      deployment: null,
      dependencies: 1,
      spans: [
        {
          id: '1',
          parent: 'request',
          operation: 'gemini-embed',
          service: 'gemini',
          offset: 8,
          duration: 23,
          outcome: 'success',
          error: 'none',
          model: 'gemini-embedding-001',
          tokens: { input: 10 },
        },
      ],
    });
    const samples = Array.from({ length: tracesPerDay + 1 }, (_, index) =>
      trace(index - tracesPerDay)
    );
    // Keep the eviction fixture in one UTC bucket even when the suite starts just after midnight.
    const fixtureDay = Math.floor(timestamp / dayMs);
    const storedAt = fixtureDay * dayMs + 10_000;
    for (let index = 0; index < samples.length; index++) samples[index].at = storedAt + index;
    for (let index = 0; index < samples.length; index += 12) {
      await Promise.all(
        samples.slice(index, index + 12).map((sample) => health.record(sample, true))
      );
    }
    const observed = await health.buckets(storedAt, storedAt + hourMs);
    assert.equal(observed[0].cells['r|portfolio-ai|POST|200|success|none'].count, tracesPerDay + 1);
    assert.equal((await health.traces(storedAt, storedAt + 1000)).length, tracesPerDay);
    assert.equal(await health.trace(samples[0].id, storedAt), null);
    assert.equal((await health.trace(samples.at(-1).id, storedAt))[0].tokens.input, 10);
    assert.equal((await health.observations()).gemini.outcome, 'success');
    assert.equal(
      (await command(['HLEN', 'isolated-observability:trace-details:' + fixtureDay])).result,
      tracesPerDay
    );
    const check = { target: 'frontend', at: storedAt, ok: true, duration: 73 };
    assert.equal(await health.check(check), true);
    assert.equal(await health.check(check), false);
    assert.deepEqual(await health.checks(storedAt, storedAt + 100), [check]);
    for (const slot of [1, 2, 4]) {
      await health.check({ ...check, at: storedAt + slot * checkInterval, ok: false });
    }
    assert.equal((await health.observations()).frontend.fails, 1);
    for (const [key, days] of [
      ['metric:' + Math.floor(storedAt / hourMs), config.metricDays],
      ['checks:' + fixtureDay, config.metricDays],
      ['traces:' + fixtureDay, config.traceDays],
      ['trace-details:' + fixtureDay, config.traceDays],
    ]) {
      const { result: ttl } = await command(['TTL', 'isolated-observability:' + key]);
      assert.ok(ttl > 0 && ttl <= (days + 1) * 86_400, key + ' TTL ' + ttl);
    }
    await Promise.all(
      ['first', 'second', 'third'].map((entry) =>
        health.edit(timestamp, (state) => {
          state.errors[entry] = { state: 'acknowledged', at: timestamp };
        })
      )
    );
    assert.equal(Object.keys((await health.state(timestamp)).errors).length, 3);
    await t.test(
      'career Redis transactions preserve revisions, limits and linked record integrity',
      async (t) => {
        const prefix = '{isolated-career}:';
        const traffic = { commands: 0, roundTrips: 0 };
        const client = new Redis(
          {
            request: ({ body, path }) => {
              traffic.roundTrips++;
              traffic.commands += path?.[0] === 'pipeline' ? body.length : 1;
              return path?.[0] === 'pipeline' ? Promise.all(body.map(command)) : command(body);
            },
          },
          { enableAutoPipelining: false }
        );
        const career = redisCareerStore(client, prefix);
        const context = (body, params = new URLSearchParams()) => ({
          body,
          params,
          signal: new AbortController().signal,
          now: timestamp,
          store,
          retentionDays: 90,
        });
        const fixture = careerFixture(career);
        const write = (body) => fixture('career-write', context(body));
        const first = id(5001);
        const fields = applicationFields({ notes: 'isolated detail' });
        const record = updateApplication(
          applicationInput.parse(fields),
          null,
          first,
          timestamp,
          'Asia/Kolkata'
        );
        const results = await Promise.allSettled([
          writeApplication(career, record, 0),
          writeApplication(career, record, 0),
        ]);
        assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
        assert.equal((await career.read('applications', first)).notes, 'isolated detail');
        assert.equal((await career.list('summaries'))[0].notes, undefined);
        assert.deepEqual(
          await career.counts(['summaries', 'assessmentIndex', 'reminders']),
          [1, 0, 0]
        );
        assert.equal((await command(['TTL', prefix + 'applications'])).result, -1);
        const second = { ...record, id: id(5002) };
        assert.equal(
          await career.commit({
            checks: [],
            changes: [{ bucket: 'applications', id: second.id, value: second }],
            applicationCaps: { active: 1, archived: 1 },
          }),
          'capacity'
        );
        const start = { ...traffic };
        const overview = await fixture(
          'career-overview',
          context(null, new URLSearchParams({ range: '30d' }))
        );
        assert.equal(overview.data.metrics.saved, 1);
        t.diagnostic(
          `Career Overview transport: ${traffic.roundTrips - start.roundTrips} trips, ${traffic.commands - start.commands} commands, plus existing session lookup`
        );
        const appBytes = (await command(['HSTRLEN', prefix + 'applications', first])).result;
        const indexBytes = (await command(['HSTRLEN', prefix + 'summaries', first])).result;
        t.diagnostic(
          `Minimal synthetic record: ${appBytes} application bytes, ${indexBytes} summary bytes`
        );

        const draft = await write({
          operation: 'generate',
          title: 'Fixture backend match',
          description:
            'Required Node.js and TypeScript plus relational databases for backend product engineering.',
          applicationId: first,
          regenerate: false,
        });
        assert.equal(draft.data.assessment.result.method, 'Rule-based fallback');
        const savedId = id(5003);
        const saved = await write({
          operation: 'save-assessment',
          id: savedId,
          draftId: draft.data.assessment.id,
          hash: draft.data.assessment.hash,
          title: 'Fixture backend match',
        });
        assert.equal(saved.data.id, savedId);
        assert.equal(
          (
            await write({
              operation: 'link-assessment',
              id: first,
              revision: 1,
              assessmentId: savedId,
            })
          ).data.assessmentId,
          savedId
        );
        assert.equal(
          (await write({ operation: 'delete-assessment', id: savedId, revision: 1, confirm: true }))
            .data.deleted,
          true
        );
        const unlinked = await career.read('applications', first);
        assert.equal(unlinked.assessmentId, null);
        assert.equal(unlinked.revision, 3);
        assert.deepEqual(unlinked.interviews, []);
        assert.deepEqual((await career.read('summaries', first)).interviews, []);

        const reminder = {
          operation: 'reminder',
          id: id(5004),
          revision: 0,
          fields: {
            title: 'Isolated reminder',
            applicationId: first,
            dateOnly: false,
            type: 'Application follow-up',
            dueAt: new Date(timestamp + dayMs).toISOString(),
            snoozedUntil: null,
            completed: false,
          },
        };
        const reminders = await Promise.all([
          write(reminder),
          write({ ...reminder, id: id(5005) }),
        ]);
        assert.equal(reminders.filter((row) => 'data' in row).length, 1);
        assert.equal(reminders.filter((row) => row.status === 409).length, 1);
        const due = await career.dueReminders(timestamp + dayMs + 1, true);
        assert.equal(due.length, 1);
        assert.equal(due[0].applicationId, first);
        assert.equal(
          (await write({ operation: 'archive', id: first, revision: 3, archived: true })).data
            .revision,
          4
        );
        assert.deepEqual(await career.dueReminders(timestamp + dayMs + 1, true), []);
        assert.equal(
          (await write({ operation: 'delete-application', id: first, revision: 4, confirm: true }))
            .data.deleted,
          true
        );
        assert.deepEqual(
          await career.counts(['summaries', 'applications', 'reminders']),
          [0, 0, 0]
        );
        assert.equal(await career.allow('ai', 1, 60), true);
        assert.equal(await career.allow('ai', 1, 60), false);
      }
    );
    await t.test(
      'monitor batching, scheduler receipts, and disabled eligibility use bounded Redis operations',
      async (t) => {
        const config = observabilityConfig({
          OBSERVABILITY_MONITOR_SECRET: randomUUID().replaceAll('-', '').repeat(2),
          OBSERVABILITY_ALERTS_ENABLED: 'true',
          TELEGRAM_BOT_TOKEN: '123456:' + 'fixtureBotToken'.repeat(2),
          TELEGRAM_CHAT_ID: '123456',
        });
        const traffic = { calls: 0, commands: 0 };
        const makeClient = (automaticDeserialization) =>
          new Redis(
            {
              request: ({ body, path }) => {
                traffic.calls++;
                traffic.commands += path?.[0] === 'pipeline' ? body.length : 1;
                return path?.[0] === 'pipeline' ? Promise.all(body.map(command)) : command(body);
              },
            },
            { automaticDeserialization, enableAutoPipelining: true }
          );
        const prefix = '{reliability-career}:';
        const career = redisCareerStore(makeClient(true), prefix);
        const baseline = createObservabilityStore(
          makeClient(false),
          config,
          'baseline-monitor',
          prefix
        );
        const optimized = createObservabilityStore(
          makeClient(false),
          config,
          'optimized-monitor',
          prefix
        );
        const start = Date.UTC(2026, 11, 10, 12, 2, 0);
        const now = start + 2000;
        for (const target of [baseline, optimized]) {
          for (const offset of [1, 2])
            await target.record({ ...trace(offset), at: start - offset * hourMs }, false, null);
        }
        const checks = ['frontend', 'public-health'].map((target) => ({
          target,
          at: start,
          ok: true,
          duration: 10,
        }));
        const reset = () => {
          traffic.calls = 0;
          traffic.commands = 0;
        };
        reset();
        await Promise.all(checks.map((item) => baseline.check(item)));
        await evaluateIncidents(baseline, config, now);
        await deliverAlerts(baseline, config, now, () => assert.fail('Empty operational queue'));
        await career.read('settings', 'owner');
        const before = { ...traffic };
        assert.equal(await career.initializeEligibility(), false);
        const passed = [];
        const handler = publicHealth(
          config,
          () => optimized,
          () => now,
          (...args) => passed.push(args)
        );
        const report = (event, provider, id, at = start) =>
          handler(
            new Request('https://fixture.test/api/health?action=report', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + config.checksSecret,
                'X-Portfolio-Monitor-Provider': provider,
                'X-Portfolio-Monitor-Trigger': event,
                'X-Portfolio-Monitor-Run': id,
              },
              body: JSON.stringify({ checks: checks.map((check) => ({ ...check, at })) }),
            })
          );
        reset();
        const first = await (await report('schedule', 'github', '100.1')).json();
        const after = { ...traffic };
        assert.equal(first.receipt.event, 'schedule');
        assert.equal(first.receipt.id, '100.1');
        assert.equal(first.inserted, 2);
        assert.equal(first.evaluationRevision, 1);
        assert.equal(passed.length, 0);
        assert.equal(before.commands - after.commands, 4);
        assert.ok(after.calls < before.calls);
        t.diagnostic(
          `Disabled, empty-queue report with two retained metric hours: ${before.commands}/${before.calls} → ${after.commands}/${after.calls} client commands/transport calls`
        );
        const repeated = await (await report('schedule', 'github', '100.1')).json();
        assert.equal(repeated.inserted, 0);
        assert.equal(repeated.duplicate, true);
        assert.equal((await optimized.state(now)).monitor.scheduled.evaluatedAt, now);
        assert.equal((await report('schedule', 'cloudflare', String(start))).status, 409);

        // Opt-in and opt-out update the gate observed by the same incident-state MGET.
        const changeSettings = (enabled, revision) =>
          career.commit({
            settingsAt: now,
            checks: [{ bucket: 'settings', id: 'owner', revision }],
            changes: [
              {
                bucket: 'settings',
                id: 'owner',
                value: { ...defaultSettings, enabled, revision: revision + 1 },
              },
            ],
          });
        assert.equal(await changeSettings(true, 0), 'ok');
        assert.equal((await optimized.state(now)).careerEnabled, true);
        const manual = await (await report('manual', 'github', '100.2')).json();
        assert.equal(manual.receipt.event, 'manual');
        assert.equal((await optimized.state(now)).monitor.lastManualSuccess.id, '100.2');
        assert.deepEqual(passed, [['manual', now, true]]);
        await career.commit({
          checks: [],
          changes: [
            {
              bucket: 'delivery',
              id: 'state',
              value: { revision: 1, entries: [{ leaseAt: now }] },
            },
          ],
        });
        assert.equal(await changeSettings(false, 1), 'busy');
        await career.commit({ checks: [], changes: [{ bucket: 'delivery', id: 'state' }] });
        assert.equal(await changeSettings(false, 1), 'ok');
        assert.equal((await optimized.state(now)).careerEnabled, false);
        assert.equal((await career.read('settings', 'owner')).enabled, false);

        await command([
          'HSET',
          '{legacy-career}:settings',
          'owner',
          JSON.stringify({ ...defaultSettings, enabled: true, revision: 4 }),
        ]);
        assert.equal(
          await redisCareerStore(makeClient(true), '{legacy-career}:').initializeEligibility(),
          true
        );
        const fallback = publicHealth(
          { ...config, scheduler: 'cloudflare' },
          () => optimized,
          () => now
        );
        const run = () =>
          fallback(
            new Request('https://fixture.test/api/health?action=report', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + config.checksSecret,
                'X-Portfolio-Monitor-Provider': 'cloudflare',
                'X-Portfolio-Monitor-Trigger': 'schedule',
                'X-Portfolio-Monitor-Run': String(start),
              },
              body: JSON.stringify({ checks }),
            })
          );
        const contested = await Promise.all([run(), run()]);
        assert.deepEqual(contested.map((response) => response.status).sort(), [200, 409]);
      }
    );
    await t.test(
      'monitor reports drive real Redis history, incident evaluation, recovery and stale status',
      async (t) => {
        const monitorConfig = observabilityConfig({
          OBSERVABILITY_MONITOR_SECRET: randomUUID().replaceAll('-', '').repeat(2),
        });
        t.mock.method(globalThis, 'fetch', async (input, init) => {
          const url = new URL(input);
          assert.equal(url.origin, 'http://redis.fixture');
          const body = JSON.parse(init.body);
          return Response.json(
            url.pathname === '/pipeline'
              ? await Promise.all(body.map(command))
              : await command(body)
          );
        });
        const rawRedis = new Redis({
          url: 'http://redis.fixture',
          token: 'fixture',
          automaticDeserialization: false,
          retry: false,
          enableAutoPipelining: false,
        });
        const operational = createObservabilityStore(rawRedis, monitorConfig, 'isolated-scheduler');
        const first = Math.floor(timestamp / checkInterval) * checkInterval;
        let clock = first + 1000;
        const sampleAt = first - hourMs;
        await operational.record({ ...trace(0), at: sampleAt }, false, null);
        const [bucket] = await operational.buckets(sampleAt, sampleAt + 1000);
        assert.equal(bucket.cells['r|portfolio-ai|POST|200|success|none'].count, 1);
        const handler = publicHealth(
          monitorConfig,
          () => operational,
          () => clock
        );
        const report = (at, frontendOk, authorized = true) =>
          handler(
            new Request('https://fixture.test/api/health?action=report', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(authorized ? { Authorization: 'Bearer ' + monitorConfig.checksSecret } : {}),
              },
              body: JSON.stringify({
                checks: [
                  { target: 'frontend', at, ok: frontendOk, duration: 40 },
                  { target: 'public-health', at, ok: true, duration: 50 },
                ],
              }),
            })
          );
        assert.equal((await report(first, true, false)).status, 401);
        for (let index = 0; index < 3; index++) {
          const at = first + index * checkInterval;
          clock = at + 1000;
          const accepted = await (await report(at, false)).json();
          assert.equal(accepted.accepted, true);
          assert.equal(accepted.inserted, 2);
        }
        assert.equal((await report(clock - 1000, true)).status, 200);
        const open = await operational.state(clock);
        assert.equal(open.incidents.length, 1);
        assert.equal(open.incidents[0].status, 'open');
        assert.equal(open.incidents[0].service, 'frontend');
        assert.equal(
          (await healthReport(operational, monitorConfig, clock, 1, {})).status,
          'Unavailable'
        );
        for (const index of [3, 4]) {
          const at = first + index * checkInterval;
          clock = at + 1000;
          assert.equal((await report(at, true)).status, 200);
        }
        assert.equal((await operational.state(clock)).incidents[0].status, 'recovered');
        assert.equal(
          (await healthReport(operational, monitorConfig, clock, 1, {})).status,
          'Operational'
        );
        clock += 3 * checkInterval;
        await operational.record(
          {
            ...trace(0),
            at: clock - 1000,
            endpoint: 'analytics-admin',
            dependencies: 0,
            spans: [],
          },
          false,
          null
        );
        const stale = await healthReport(operational, monitorConfig, clock, 1, {});
        assert.equal(stale.status, 'Unknown');
        assert.equal(
          stale.services.find(({ service }) => service === 'analytics-admin').status,
          'Operational'
        );
        assert.equal(
          stale.services.find(({ service }) => service === 'frontend').status,
          'Unknown'
        );
        const frontend = stale.checks.find(({ service }) => service === 'frontend').totals;
        assert.equal(frontend.failed, 3);
        assert.equal(frontend.success, 2);
        assert.ok(frontend.missing > 0);
        assert.equal(stale.objectives.checkedAvailability.observed, null);
      }
    );
    const campaign = {
      id: id(404),
      name: 'Fixture',
      source: 'linkedin',
      medium: 'profile',
      identifier: 'job-search',
      archived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      revision: 1,
    };
    assert.equal(await store.writeCampaign(campaign.id, 0, campaign), 'ok');
    assert.deepEqual(await store.campaign(campaign.id), campaign);
    assert.deepEqual(await store.listCampaigns(), [campaign]);
    const edits = await Promise.all([
      store.writeCampaign(campaign.id, 1, { ...campaign, revision: 2, name: 'Edited' }),
      store.writeCampaign(campaign.id, 1, { ...campaign, revision: 2, archived: true }),
    ]);
    assert.deepEqual(edits.sort(), ['conflict', 'ok']);
    assert.equal(await store.writeCampaign(campaign.id, 2, null), 'ok');
    assert.equal(await store.campaign(campaign.id), null);
    await store.cacheWrite('insights:v1:fixture', JSON.stringify({ status: 'rules' }), 300);
    assert.equal(await store.cacheRead('insights:v1:fixture'), '{"status":"rules"}');
    assert.equal(await store.claimInsight('fixture', 'token-a'), 'ok');
    assert.equal(await store.claimInsight('fixture', 'token-b'), 'pending');
    await store.releaseInsight('fixture', 'token-b');
    assert.equal(await store.claimInsight('fixture', 'token-b'), 'pending');
    await store.releaseInsight('fixture', 'token-a');
    assert.equal(await store.claimInsight('elsewhere', 'token-b'), 'limited');
    const visit = (sequence, fields) => activity({ id: id(sequence), timestamp, ...fields });
    assert.ok(await store.track([visit(1), visit(2), visit(2)], 'address-a', 1));
    assert.ok(await store.track([visit(1)], 'address-a', 1));
    assert.ok(
      await store.track(
        [visit(3, { visitor: id(3000) }), visit(4, { visitor: id(3000) })],
        'address-b',
        1
      )
    );
    assert.ok(await store.track([visit(5, { session: id(2001) })], 'address-a', 1));
    const window = { start: timestamp - dayMs, end: timestamp + 100 };
    const rows = await collect(store, window);
    assert.equal(rows.length, 5);
    assert.equal(rows.find(({ event }) => event.id === id(5)).event.visitorType, 'Returning');
    assert.equal(rows.find(({ event }) => event.id === id(2)).event.visitorType, 'First-time');
    const older = await collect(store, { ...window, cursor: rows[1].cursor });
    assert.deepEqual(older, rows.slice(2));
    const journey = await collect(store, { ...window, session: id(2000) });
    assert.deepEqual(journey, rows.filter(({ event }) => event.session === id(2000)).reverse());
    assert.deepEqual(
      await collect(store, { ...window, session: id(2000), cursor: journey[0].cursor }),
      journey.slice(1)
    );
    assert.deepEqual(await collect(store, { ...window, end: timestamp }), []);
    assert.ok(await store.track([visit(6, { timestamp: timestamp + dayMs })], 'address-a', 1));
    assert.equal(
      (await collect(store, { ...window, end: timestamp + dayMs + 1 }))[0].event.id,
      id(6)
    );
    const wide = { start: timestamp - 12 * dayMs, end: timestamp + dayMs + 1 };
    const beforeRead = pipelines;
    const orderedWide = await collect(store, wide);
    assert.equal(pipelines - beforeRead, 3);
    const beforeFullScan = pipelines;
    assert.deepEqual(await collect(store, { ...wide, fullScan: true }), orderedWide);
    assert.equal(pipelines - beforeFullScan, 2);
    const firstDay = Math.floor(timestamp / dayMs);
    for (const key of [
      `day:${firstDay}`,
      `journey:${id(2000)}:${firstDay}`,
      `event:${id(1)}`,
      `visitor:${id(1000)}`,
    ]) {
      const { result } = await command(['TTL', `isolated-test:${key}`]);
      assert.ok(result > 0 && result <= 172800, key);
    }
    for (let i = 0; i < 6; i++) assert.equal(await store.allowLogin('address-a'), true);
    assert.equal(await store.allowLogin('address-a'), false);
    assert.equal(await store.allowLogin('address-b'), true);
    for (let i = 0; i < 20; i++) assert.equal(await store.track([visit(1)], 'address-c', 1), true);
    assert.equal(await store.track([visit(7)], 'address-c', 1), false);
    const pagination = createStore(redis, 'numbered-test');
    for (let i = 0; i < 248; i += 12) {
      const batch = Array.from({ length: Math.min(12, 248 - i) }, (_, j) =>
        visit(10000 + i + j, {
          timestamp: i < 120 ? timestamp - dayMs : timestamp,
        })
      );
      assert.ok(await pagination.track(batch, i < 120 ? 'older' : 'newer', 2));
    }
    const range = { start: timestamp - dayMs, end: timestamp + 1 };
    const ordered = await collect(pagination, range);
    assert.equal(ordered.length, 248);
    for (const pageSize of [10, 25, 50, 100]) {
      const first = await pagination.numberedPage({ ...range, page: 1, pageSize });
      assert.equal(first.totalRecords, 248);
      assert.deepEqual(first.rows, ordered.slice(0, pageSize));
      const last = await pagination.numberedPage({ ...range, page: 999, pageSize });
      assert.equal(last.page, Math.ceil(248 / pageSize));
      assert.deepEqual(last.rows, ordered.slice((last.page - 1) * pageSize));
    }
    const acrossBuckets = await pagination.numberedPage({ ...range, page: 2, pageSize: 100 });
    assert.deepEqual(acrossBuckets.rows, ordered.slice(100, 200));
    assert.ok(await pagination.track([visit(12000, { timestamp: timestamp + 1 })], 'newer', 2));
    assert.deepEqual(
      await pagination.numberedPage({ ...range, page: 2, pageSize: 100 }),
      acrossBuckets
    );
    const latest = await pagination.numberedPage({
      ...range,
      end: timestamp + 2,
      page: 1,
      pageSize: 10,
    });
    assert.equal(latest.totalRecords, 249);
    assert.equal(latest.rows.length, 10);
    assert.equal(latest.rows[0].event.id, id(12000));
    const expiryStore = createStore(redis, 'isolated-test-expiry', 2);
    assert.equal(
      await expiryStore.track([visit(8, { timestamp: Date.now() })], 'address-a', 1),
      true
    );
    await setTimeout(2250);
    for (const key of [`day:${firstDay}`, `journey:${id(2000)}:${firstDay}`, `event:${id(8)}`]) {
      assert.equal((await command(['EXISTS', `isolated-test-expiry:${key}`])).result, 0);
    }
  }
);
