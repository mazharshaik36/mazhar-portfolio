import type { RefObject } from 'react';
import { ShieldCheck } from 'lucide-react';
import PrivacyControls from '../../analytics/PrivacyControls';
import PortfolioDialog, { DialogCloseButton } from './PortfolioDialog';
import '../../analytics/privacy.css';

type PrivacyModalProps = {
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
};

export default function PrivacyModal({ onClose, returnFocusRef }: PrivacyModalProps) {
  return (
    <PortfolioDialog
      className="privacy-modal"
      titleId="privacy-title"
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    >
      <header className="case-study-header privacy-header">
        <div className="case-study-brand case-study-hero-copy">
          <span className="case-study-brand-icon">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <h2 id="privacy-title">Privacy</h2>
        </div>
        <DialogCloseButton label="Close privacy" onClose={onClose} />
      </header>
      <section
        className="case-study-detail privacy-body"
        aria-label="Privacy disclosure"
        tabIndex={0}
      >
        <p>
          This portfolio uses first-party analytics to understand how visitors use the site. It
          starts automatically in eligible regions. In other regions you can choose to allow it
          below.
        </p>
        <p>
          Analytics uses random browser and session IDs, visit times, approximate city, region and
          country, browser and device categories, referring platforms, approved campaign labels and
          feature interactions. Records are kept for up to 90 days. Turning analytics off stops
          future tracking and clears the browser’s analytics IDs. Global Privacy Control is also
          respected.
        </p>
        <PrivacyControls />
      </section>
    </PortfolioDialog>
  );
}
