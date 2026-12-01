import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

type DetailModalProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  onClose: () => void;
};

export default function DetailModal({
  title,
  subtitle,
  children,
  onClose,
}: DetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      className="portfolio-detail-modal"
      aria-labelledby="portfolio-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="detail-modal-inner">
        <header className="detail-modal-header">
          <div>
            <span className="section-kicker">PROFESSIONAL PORTFOLIO</span>
            <h2 id="portfolio-detail-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="detail-modal-close"
            aria-label="Close details"
            onClick={onClose}
          >
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="detail-modal-body">{children}</div>
      </div>
    </dialog>,
    document.body
  );
}
