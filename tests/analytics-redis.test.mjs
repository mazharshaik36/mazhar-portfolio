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
import { dayMs } from '../shared/analytics.ts';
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
      const { stdout } = await exec(cliBin, ['-s', socket, '--json', ...args.map(String)]);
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
    const redis = new Redis(
      {
        request: ({ body, path }) =>
          path?.[0] === 'pipeline' ? Promise.all(body.map(command)) : command(body),
      },
      { automaticDeserialization: false, enableAutoPipelining: false }
    );
    const store = createStore(redis, 'isolated-test');
    const timestamp = Date.now();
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
