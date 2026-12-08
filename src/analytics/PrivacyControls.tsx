import { useEffect, useSyncExternalStore } from 'react';
import { privacyChoice, resolvePrivacyChoice, setPrivacyChoice, subscribePrivacy } from './tracker';

export default function PrivacyControls() {
  const choice = useSyncExternalStore(subscribePrivacy, privacyChoice);

  useEffect(() => {
    resolvePrivacyChoice();
  }, []);

  return (
    <>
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
    </>
  );
}
