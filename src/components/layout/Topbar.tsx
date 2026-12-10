import { track } from '../../analytics/tracker';
import AILauncher from '../ai/AILauncher';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Mail, MapPin, Moon, Phone, Sun } from 'lucide-react';

type TopbarProps = {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
};

function Topbar({ theme, onToggleTheme }: TopbarProps) {
  const [showHeaderContact, setShowHeaderContact] = useState(false);
  const contactRef = useRef<HTMLDivElement>(null);
  const contactButtonRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!showHeaderContact) return;

    let focusTimer: number | undefined;

    const closeIfOutside = (target: EventTarget | null) => {
      if (target instanceof Node && contactRef.current && !contactRef.current.contains(target)) {
        setShowHeaderContact(false);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      closeIfOutside(event.target);
    };

    const handleFocusIn = (event: FocusEvent) => {
      closeIfOutside(event.target);
    };

    const handleFocusOut = () => {
      window.clearTimeout(focusTimer);

      focusTimer = window.setTimeout(() => {
        closeIfOutside(document.activeElement);
      }, 0);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowHeaderContact(false);
        contactButtonRef.current?.focus({
          preventScroll: true,
        });
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('keydown', handleEscape, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('keydown', handleEscape, true);
    };
  }, [showHeaderContact]);

  return (
    <header className="topbar">
      <a className="brand" href="#home">
        <span className="brand-symbol">
          M<span></span>
        </span>

        <div className="brand-info">
          <span className="brand-name">MAZHAR HUSSAIN SHAIK</span>

          <span className="header-location mobile-location">
            <MapPin size={11} aria-hidden="true" />
            BANGALORE, INDIA
          </span>
        </div>
      </a>

      <div className="header-right">
        <span className="header-location desktop-location">
          <MapPin size={13} aria-hidden="true" />
          BANGALORE, INDIA
        </span>

        <AILauncher />

        <button
          className="theme-toggle"
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? (
            <Sun size={17} aria-hidden="true" />
          ) : (
            <Moon size={17} aria-hidden="true" />
          )}
        </button>

        <div
          className="header-contact-wrap"
          ref={contactRef}
          onBlur={(event) => {
            const nextFocusedElement = event.relatedTarget;

            if (
              nextFocusedElement instanceof Node &&
              !event.currentTarget.contains(nextFocusedElement)
            ) {
              setShowHeaderContact(false);
            }
          }}
        >
          <button
            className="header-contact"
            ref={contactButtonRef}
            type="button"
            aria-expanded={showHeaderContact}
            aria-controls={showHeaderContact ? 'header-contact-reveal' : undefined}
            onClick={() => {
              if (!showHeaderContact) track('contact_clicked');
              setShowHeaderContact((visible) => !visible);
            }}
          >
            LET'S TALK
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>

          <>
            {showHeaderContact && (
              <motion.div
                id="header-contact-reveal"
                className="contact-reveal header-contact-reveal"
                role="group"
                aria-label="Professional contact information"
                initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.18,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <div className="contact-dropdown-heading">
                  <strong>Let's connect.</strong>
                  <span>Professional opportunities &amp; inquiries</span>
                </div>

                <a href="tel:+918686257708" className="contact-method">
                  <Phone size={17} aria-hidden="true" />
                  <span className="contact-method-copy">
                    <small>PHONE</small>
                    <strong>+91 86862 57708</strong>
                  </span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>

                <a
                  href="mailto:mazharshaik536@gmail.com"
                  className="contact-method"
                  data-analytics="email_clicked"
                >
                  <Mail size={17} aria-hidden="true" />
                  <span className="contact-method-copy">
                    <small>EMAIL</small>
                    <strong>mazharshaik536@gmail.com</strong>
                  </span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </motion.div>
            )}
          </>
        </div>
      </div>
    </header>
  );
}

export default Topbar;
