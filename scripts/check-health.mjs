import { performance } from 'node:perf_hooks';
import { readFile, rename, writeFile } from 'node:fs/promises';

const origin = 'https://mazhar-portfolio-gamma.vercel.app';
const secret = process.env.OBSERVABILITY_MONITOR_SECRET;
const stateFile =
  process.env.OBSERVABILITY_MONITOR_STATE_FILE || './portfolio-monitor-pending.json';
const period = 300_000;

async function check(target, path) {
  const at = Date.now();
  const started = performance.now();
  let ok = false;
  try {
    const response = await fetch(origin + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { 'Sec-GPC': '1' },
    });
    if (target === 'frontend') {
      ok = response.ok && response.headers.get('content-type')?.includes('text/html') === true;
      await response.body?.cancel();
    } else {
      ok = response.ok && (await response.json()).status === 'ok';
    }
  } catch {
    // A failed request is an observed check. The spool keeps it through an outage.
  }
  return { target, at, ok, duration: Math.round(performance.now() - started) };
}

async function run() {
  if (!/^[a-f\d]{64}$/i.test(secret ?? ''))
    throw new Error('Configure the monitor credential before scheduling.');
  const now = Date.now();
  const raw = await readFile(stateFile, 'utf8').catch((error) => {
    if (error?.code === 'ENOENT') return '[]';
    throw error;
  });
  const pending = JSON.parse(raw).filter((item) => item.at >= now - 46 * 3_600_000);
  const observed = await Promise.all([
    check('frontend', '/'),
    check('public-health', '/api/health'),
  ]);
  const bySlot = new Map();
  for (const item of [...pending, ...observed]) {
    const key = item.target + ':' + Math.floor(item.at / period);
    if (!bySlot.has(key)) bySlot.set(key, item);
  }
  const records = [...bySlot.values()].slice(-1152);
  const persist = async (items) => {
    await writeFile(stateFile + '.tmp', JSON.stringify(items), { mode: 0o600 });
    await rename(stateFile + '.tmp', stateFile);
  };
  await persist(records);
  while (records.length) {
    const part = records.slice(0, 24);
    const response = await fetch(origin + '/api/health?action=report', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(25_000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + secret,
        'X-Portfolio-Monitor-Trigger':
          process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_EVENT_NAME === 'schedule'
            ? 'schedule'
            : 'manual',
      },
      body: JSON.stringify({ checks: part }),
    });
    if (!response.ok || (await response.json()).accepted !== true)
      throw new Error('The monitor could not submit its pending checks.');
    records.splice(0, part.length);
    await persist(records);
  }
  if (observed.every(({ ok }) => ok)) {
    console.log('Submitted successful frontend and public health observations.');
  } else {
    console.error('Submitted observations with a failed health check.');
    process.exitCode = 1;
  }
}

try {
  await run();
} catch {
  console.error(
    'The portfolio monitor did not finish. Check credentials, scheduling, network, and the local spool.'
  );
  process.exitCode = 1;
}
