import { useState } from 'react';
import { privacyChoice, setPrivacyChoice } from './tracker';
import './privacy.css';

export default function PrivacyControls() {
  const [choice, setChoice] = useState(privacyChoice);
  const blocked = choice === 'gpc' || choice === 'owner';

  return (
    <details className="portfolio-privacy" onToggle={() => setChoice(privacyChoice())}>
      <summary>Analytics privacy</summary>
      <p>
        If you opt in, this portfolio uses random browser and session IDs, visit times, approximate
        city, region and country, browser and device categories, referring platforms, approved
        campaign labels and feature interactions. This helps me understand how visitors use the
        portfolio.
      </p>
      <p>
        Analytics records are retained for up to 90 days. Analytics excludes IP addresses, AI
        messages, search text and contact details. You can stop future tracking and clear the
        browser’s analytics IDs at any time.
      </p>
      <p role="status">
        {choice === 'gpc' && 'Tracking is off because Global Privacy Control is enabled.'}
        {choice === 'owner' && 'This browser is excluded from tracking.'}
        {choice === 'enabled' && 'You have opted in to analytics.'}
        {choice === 'disabled' && 'Tracking is off.'}
      </p>
      {!blocked && (
        <button type="button" onClick={() => setChoice(setPrivacyChoice(choice !== 'enabled'))}>
          {choice === 'enabled' ? 'Turn off analytics' : 'Allow analytics'}
        </button>
      )}
    </details>
  );
}
