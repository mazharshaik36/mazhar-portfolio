import { readFile } from 'node:fs/promises';
import { analyticsConfig, analyticsHandler, dashboardShell } from '../server/analytics/http.ts';
import { connectStore } from '../server/analytics/store.ts';
import { observabilityConfig } from '../server/observability/config.ts';
import { adminHealth } from '../server/observability/http.ts';
import { analyticsEndpoint, instrumentRequest } from '../server/observability/instrument.ts';
import { productionRecorder } from '../server/observability/runtime.ts';
import { connectObservability } from '../server/observability/store.ts';

const observation = observabilityConfig();
const handle = analyticsHandler({
  config: analyticsConfig(process.env),
  store: connectStore,
  probe: (signal) => connectStore(signal, true),
  health: adminHealth(observation, (signal) => connectObservability(observation, signal)),
  async shell() {
    return dashboardShell(await readFile(new URL('../dist/index.html', import.meta.url), 'utf8'));
  },
});

export default { fetch: instrumentRequest(handle, analyticsEndpoint, productionRecorder()) };
