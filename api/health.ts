import { observabilityConfig } from '../server/observability/config.ts';
import { publicHealth } from '../server/observability/http.ts';
import { connectObservability } from '../server/observability/store.ts';

const config = observabilityConfig();
export default { fetch: publicHealth(config, (signal) => connectObservability(config, signal)) };
