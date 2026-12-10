import {
  interval,
  monitorHeaders,
  nodeExecution,
  probeProduction,
  reportReceipt,
  submitObservations,
} from './monitor-client.mjs';
import { readFile, rename, writeFile } from 'node:fs/promises';

const stateFile =
  process.env.OBSERVABILITY_MONITOR_STATE_FILE || './portfolio-monitor-pending.json';

async function run() {
  const headers = monitorHeaders(
    process.env.OBSERVABILITY_MONITOR_SECRET,
    nodeExecution(process.env)
  );
  const now = Date.now();
  const raw = await readFile(stateFile, 'utf8').catch((error) => {
    if (error?.code === 'ENOENT') return '[]';
    throw error;
  });
  const pending = JSON.parse(raw).filter((item) => item.at >= now - 46 * 3_600_000);
  const observed = await probeProduction();
  const bySlot = new Map();
  for (const item of [...pending, ...observed]) {
    const key = item.target + ':' + Math.floor(item.at / interval);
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
    const result = await submitObservations(part, headers);
    reportReceipt(result);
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
