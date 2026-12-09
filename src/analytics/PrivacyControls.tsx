import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { privacyChoice, resolvePrivacyChoice, setPrivacyChoice, subscribePrivacy } from './tracker';

export default function PrivacyControls() {
  const choice = useSyncExternalStore(subscribePrivacy, privacyChoice);
  const firstAction = useRef<HTMLButtonElement>(null);
  const restoreActionFocus = useRef(false);

  useEffect(() => {
    resolvePrivacyChoice();
  }, []);

  useLayoutEffect(() => {
    if (!restoreActionFocus.current || choice === 'checking') return;

    restoreActionFocus.current = false;
    if (document.activeElement === document.body) {
      firstAction.current?.focus({ preventScroll: true });
    }
  }, [choice]);

  if (choice === 'blocked' || choice === 'checking') return null;

  const canAllow = choice === 'opted-out';

  function changePreference(enabled: boolean) {
    firstAction.current?.focus({ preventScroll: true });
    restoreActionFocus.current = true;
    setPrivacyChoice(enabled);
  }

  return (
    <div className="privacy-actions">
      <button
        ref={firstAction}
        type="button"
        className={canAllow ? 'dialog-action privacy-primary' : 'dialog-action'}
        onClick={() => changePreference(canAllow)}
      >
        {canAllow ? 'Allow analytics' : 'Turn off analytics'}
      </button>
      {choice === 'consent-required' && (
        <button
          type="button"
          className="dialog-action privacy-primary"
          onClick={() => changePreference(true)}
        >
          Allow analytics
        </button>
      )}
    </div>
  );
}
