import { readFile } from 'node:fs/promises';
import { analyticsConfig, analyticsHandler, dashboardShell } from '../server/analytics/http.ts';
import { connectStore } from '../server/analytics/store.ts';

const handle = analyticsHandler({
  config: analyticsConfig(process.env),
  store: connectStore,
  probe: (signal) => connectStore(signal, true),
  async shell() {
    return dashboardShell(await readFile(new URL('../dist/index.html', import.meta.url), 'utf8'));
  },
});

export default { fetch: handle };
