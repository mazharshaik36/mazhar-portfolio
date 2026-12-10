import { waitUntil } from '@vercel/functions';
import { observabilityConfig } from '../server/observability/config.ts';
import { publicHealth } from '../server/observability/http.ts';
import { connectObservability } from '../server/observability/store.ts';

const config = observabilityConfig();
export default {
  fetch: publicHealth(
    config,
    (signal) => connectObservability(config, signal),
    Date.now,
    (trigger, now) => {
      if (!config.enabled || !config.telegram) return;
      waitUntil(
        (async () => {
          const [{ processCareerNotifications }, { connectCareer }, { analyticsConfig }] =
            await Promise.all([
              import('../server/career/notifications.ts'),
              import('../server/career/store.ts'),
              import('../server/analytics/http.ts'),
            ]);
          const signal = AbortSignal.timeout(10_000);
          await processCareerNotifications(
            connectCareer(signal),
            config,
            trigger,
            now,
            signal,
            analyticsConfig(process.env).retentionDays
          );
        })().catch(() => {
          // Career delivery is isolated from health reporting.
        })
      );
    }
  ),
};
