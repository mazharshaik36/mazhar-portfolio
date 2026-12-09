import { waitUntil } from '@vercel/functions';
import { deploymentInfo, observabilityConfig } from './config.ts';
import { connectObservability } from './store.ts';

export function productionRecorder() {
  const config = observabilityConfig();
  if (!config.enabled) return;
  let store: ReturnType<typeof connectObservability> | undefined;
  return {
    sample: config.sample,
    deployment: () => deploymentInfo(Date.now())?.id ?? null,
    defer: waitUntil,
    write: async (...args: Parameters<ReturnType<typeof connectObservability>['record']>) => {
      store ??= connectObservability(config);
      await store.record(...args);
    },
  };
}
