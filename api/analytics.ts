import { readFile } from 'node:fs/promises';
import { analyticsConfig, analyticsHandler, dashboardShell } from '../server/analytics/http.ts';
import { connectStore } from '../server/analytics/store.ts';
import { observabilityConfig } from '../server/observability/config.ts';
import { adminHealth } from '../server/observability/http.ts';
import { analyticsEndpoint, instrumentRequest } from '../server/observability/instrument.ts';
import { productionRecorder } from '../server/observability/runtime.ts';
import { connectObservability } from '../server/observability/store.ts';

const observation = observabilityConfig();
let entry: Promise<string> | undefined;
const handle = analyticsHandler({
  config: analyticsConfig(process.env),
  store: connectStore,
  probe: (signal) => connectStore(signal, true),
  health: adminHealth(observation, (signal) => connectObservability(observation, signal)),
  async shell(sessionMs) {
    entry ??= readFile(new URL('../dist/analytics-entry.html', import.meta.url), 'utf8').catch(
      (error) => {
        entry = undefined;
        throw error;
      }
    );
    return dashboardShell(await entry, sessionMs);
  },
});

export default { fetch: instrumentRequest(handle, analyticsEndpoint, productionRecorder()) };
