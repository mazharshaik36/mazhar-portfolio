import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

type PortfolioDialogProps = {
  children: ReactNode;
  titleId: string;
  className?: string;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

export function DialogCloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button type="button" className="dialog-close" onClick={onClose} aria-label={label}>
      <X size={21} aria-hidden="true" />
    </button>
  );
}

export default function PortfolioDialog({
  children,
  titleId,
  className = '',
  onClose,
  returnFocusRef,
}: PortfolioDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = returnFocusRef?.current ?? document.activeElement;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    const previousScrollbarGutter = root.style.scrollbarGutter;
    const { scrollX, scrollY } = window;

    if (root.clientWidth < window.innerWidth && getComputedStyle(root).scrollbarGutter === 'auto') {
      root.style.scrollbarGutter = 'stable';
    }
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    dialog.querySelector<HTMLElement>('.dialog-close')?.focus({ preventScroll: true });

    return () => {
      dialog.close();
      root.style.overflow = previousRootOverflow;
      document.body.style.overflow = previousBodyOverflow;
      root.style.scrollbarGutter = previousScrollbarGutter;
      if (window.scrollX !== scrollX || window.scrollY !== scrollY)
        window.scrollTo(scrollX, scrollY);
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, [returnFocusRef]);

  return createPortal(
    <dialog
      ref={dialogRef}
      className={`case-study-modal case-study-native ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;

        const focusable = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            ':is(a[href], button, input, select, textarea, [tabindex]):not(:disabled)'
          )
        ).filter(
          (element) =>
            element.tabIndex >= 0 && element.checkVisibility({ checkVisibilityCSS: true })
        );
        const first = focusable[0];
        const last = focusable.at(-1);
        const current = document.activeElement;

        if (event.shiftKey ? current === first : current === last) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }}
    >
      <div className="case-study-native-inner">{children}</div>
    </dialog>,
    document.body
  );
}
