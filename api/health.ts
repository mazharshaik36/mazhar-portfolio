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
    (trigger, now, eligibility) => {
      if (!config.enabled || !config.telegram) return;
      waitUntil(
        (async () => {
          const { connectCareer } = await import('../server/career/store.ts');
          const signal = AbortSignal.timeout(10_000);
          const store = connectCareer(signal);
          if (eligibility === null && !(await store.initializeEligibility())) return;
          const [{ processCareerNotifications }, { analyticsConfig }] = await Promise.all([
            import('../server/career/notifications.ts'),
            import('../server/analytics/http.ts'),
          ]);
          await processCareerNotifications(
            store,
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
