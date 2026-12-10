import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { nodeExecution } from '../scripts/monitor-client.mjs';
import { cron, runScheduled } from '../scripts/cloudflare-monitor/worker.mjs';
import { observabilityConfig } from '../server/observability/config.ts';
import {
  budgetStatus,
  monitorExecution,
  resourceBudget,
  schedulerStatus,
} from '../server/observability/operations.ts';
import { careerAiDailyLimit, monitorInterval } from '../shared/operations.ts';
import { createMatch } from '../server/career/match.ts';
import { memoryCareer } from './career-fixtures.mjs';

test('scheduled execution classification requires provenance and counts operator reruns as manual', () => {
  const env = {
    GITHUB_ACTIONS: 'true',
    GITHUB_RUN_ID: '10000',
    GITHUB_RUN_ATTEMPT: '1',
    GITHUB_EVENT_NAME: 'schedule',
  };
  assert.deepEqual(nodeExecution(env), { provider: 'github', event: 'schedule', id: '10000.1' });
  assert.equal(nodeExecution({ ...env, GITHUB_RUN_ATTEMPT: '2' }).event, 'manual');
  assert.equal(nodeExecution({ ...env, GITHUB_EVENT_NAME: 'workflow_dispatch' }).event, 'manual');
  assert.equal(nodeExecution({ ...env, GITHUB_RUN_ID: '' }).provider, 'local');
  assert.equal(monitorExecution(new Headers({ 'X-Portfolio-Monitor-Trigger': 'schedule' })), null);
  assert.equal(
    monitorExecution(
      new Headers({
        'X-Portfolio-Monitor-Provider': 'github',
        'X-Portfolio-Monitor-Trigger': 'schedule',
        'X-Portfolio-Monitor-Run': 'invalid',
      })
    ),
    null
  );
});

test('Cloudflare fallback makes two genuine fixture probes and submits once with bounded requests', async () => {
  const secret = randomBytes(32).toString('hex');
  const calls = [];
  const now = Date.now();
  const send = async (url, init) => {
    calls.push(url);
    assert.ok(init.signal);
    if (url.endsWith('/api/health')) return Response.json({ status: 'ok' });
    if (url.endsWith('/api/health?action=report')) {
      assert.equal(init.headers.Authorization, 'Bearer ' + secret);
      assert.equal(init.headers['X-Portfolio-Monitor-Provider'], 'cloudflare');
      assert.equal(init.headers['X-Portfolio-Monitor-Trigger'], 'schedule');
      const entries = JSON.parse(init.body).checks;
      assert.equal(entries[0].at, entries[1].at);
      assert.deepEqual(
        entries.map(({ ok, target }) => [target, ok]),
        [
          ['frontend', true],
          ['public-health', true],
        ]
      );
      return Response.json({ accepted: true });
    }
    assert.equal(init.headers['Sec-GPC'], '1');
    return new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } });
  };
  await runScheduled({ scheduledTime: now, cron }, { OBSERVABILITY_MONITOR_SECRET: secret }, send);
  assert.equal(calls.length, 3);
  await assert.rejects(
    runScheduled({ scheduledTime: now - 61000, cron }, {}, send),
    /execution window/
  );
  assert.equal(calls.length, 3);
});

test('scheduler freshness requires current observations and never derives from a manual receipt', () => {
  const now = Date.UTC(2026, 11, 10, 12, 5, 0);
  const config = observabilityConfig({});
  const previous = now - monitorInterval;
  const checks = ['frontend', 'public-health'].map((target) => ({
    target,
    at: previous,
    ok: false,
    duration: 20,
  }));
  assert.equal(schedulerStatus(config, undefined, false, [], now).freshness, 'Unknown');
  const manual = {
    provider: 'local',
    event: 'manual',
    id: null,
    healthy: true,
    evaluatedAt: previous,
    observedAt: previous,
  };
  const status = schedulerStatus(
    config,
    { lastManualSuccess: manual, evaluatedAt: previous },
    false,
    checks,
    now
  );
  assert.equal(status.manual, manual);
  assert.equal(status.scheduled, null);
  assert.equal(status.missingSlots, 2);
  assert.equal(status.career, 'Disabled');
  assert.equal(status.freshness, 'Recent observations');
  assert.equal(
    schedulerStatus(config, undefined, null, checks, now + 4 * monitorInterval).freshness,
    'Unknown'
  );
});

test('only measured app quotas receive utilization warnings and remaining balances', () => {
  assert.deepEqual(
    [69, 70, 85, 95].map((used) => budgetStatus(used, 100)),
    ['Within limit', 'Warning', 'High usage', 'Critical']
  );
  const budget = resourceBudget({
    requests: 30,
    redis: 41,
    gemini: 5,
    meanMs: 31,
    geminiHits: 2,
    quotaFailures: 1,
    careerAiUsed: 30,
    opTelegramAttempts: 0,
    checks: 2,
    careerAttempts: null,
    careerProcessingAt: null,
  });
  assert.deepEqual(
    budget
      .filter(({ remaining }) => remaining !== undefined)
      .map((row) => [row.resource, row.remaining, row.status]),
    [['Career Gemini budget', 0, 'Critical']]
  );
  assert.equal(budget.find(({ type }) => type === 'Estimated').resource, 'Redis operation costs');
  assert.match(budget.find(({ resource }) => resource === 'Gemini activity').allowance, /Unknown/);
});

test('explicit Career Gemini attempts fall back after the local budget without another provider call', async () => {
  const store = memoryCareer();
  let attempts = 0;
  const provider = async () => {
    attempts++;
    return { preferred: [], evidence: [] };
  };
  for (let i = 0; i <= careerAiDailyLimit; i++) {
    const result = await createMatch(
      store,
      'Fixture',
      'Required Node.js and TypeScript. Test variant ' + i,
      false,
      Date.now(),
      new AbortController().signal,
      provider,
      async () => true
    );
    if (i === careerAiDailyLimit) assert.equal(result.assessment.method, 'Rule-based fallback');
  }
  assert.equal(attempts, careerAiDailyLimit);
});
