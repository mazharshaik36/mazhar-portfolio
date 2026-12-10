import {
  monitorHeaders,
  probeProduction,
  reportReceipt,
  submitObservations,
} from '../monitor-client.mjs';

export const cron = '2-57/5 * * * *';
export async function runScheduled(controller, env, send = fetch) {
  const delay = Date.now() - controller.scheduledTime;
  // A late/duplicate platform event cannot extend this execution into the next planned interval.
  if (!Number.isSafeInteger(controller.scheduledTime) || delay < -5000 || delay > 60_000)
    throw new Error('The monitor event is outside its execution window.');
  const headers = monitorHeaders(env.OBSERVABILITY_MONITOR_SECRET, {
    provider: 'cloudflare',
    event: controller.cron === cron ? 'schedule' : 'manual',
    id: String(controller.scheduledTime),
  });
  const observations = await probeProduction(send);
  const result = await submitObservations(observations, headers, send);
  reportReceipt(result);
  if (observations.some((check) => !check.ok))
    throw new Error('The observed production health check failed.');
}

export default { scheduled: (controller, env) => runScheduled(controller, env) };
