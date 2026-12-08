import { useSyncExternalStore } from 'react';
import { privacyChoice, setPrivacyChoice, subscribePrivacy } from './tracker';
import './privacy.css';

export default function PrivacyControls() {
  const choice = useSyncExternalStore(subscribePrivacy, privacyChoice);

  return (
    <details className="portfolio-privacy">
      <summary>Privacy</summary>
      <p>
        This portfolio uses first-party analytics to understand how visitors use the site. It starts
        in eligible regions automatically. In other regions you can choose to allow it below.
      </p>
      <p>
        Analytics uses random browser and session IDs, visit times, approximate city, region and
        country, browser and device categories, referring platforms, approved campaign labels and
        feature interactions. Records are kept for up to 90 days. Turning analytics off stops future
        tracking and clears the browser’s analytics IDs. Global Privacy Control is also respected.
      </p>
      {(choice === 'enabled' || choice === 'consent-required') && (
        <button type="button" onClick={() => setPrivacyChoice(false)}>
          Turn off analytics
        </button>
      )}
      {(choice === 'opted-out' || choice === 'consent-required') && (
        <button type="button" onClick={() => setPrivacyChoice(true)}>
          Allow analytics
        </button>
      )}
    </details>
  );
}
