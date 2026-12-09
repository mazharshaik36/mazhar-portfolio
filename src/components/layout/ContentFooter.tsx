import type { RefObject } from 'react';

type ContentFooterProps = {
  onOpenPrivacy: () => void;
  privacyTriggerRef: RefObject<HTMLButtonElement | null>;
};

function ContentFooter({ onOpenPrivacy, privacyTriggerRef }: ContentFooterProps) {
  return (
    <footer className="content-footer">
      <span className="footer-meta">
        <span>
          DESIGNED & BUILT WITH INTENT <span className="footer-dot">·</span>{' '}
          {new Date().getFullYear()}
        </span>
        <span className="footer-privacy-group">
          <span className="footer-dot" aria-hidden="true">
            ·
          </span>
          <button
            ref={privacyTriggerRef}
            className="footer-privacy"
            type="button"
            aria-haspopup="dialog"
            onClick={onOpenPrivacy}
          >
            Privacy
          </button>
        </span>
      </span>
      <span className="footer-name">SHAIK MAZHAR HUSSAIN</span>
    </footer>
  );
}

export default ContentFooter;
