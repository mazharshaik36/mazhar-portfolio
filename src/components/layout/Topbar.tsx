import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Mail, MapPin, Moon, Phone, Sun } from 'lucide-react';

type TopbarProps = {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
};

function Topbar({ theme, onToggleTheme }: TopbarProps) {
  const [showHeaderContact, setShowHeaderContact] = useState(false);
  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showHeaderContact) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (contactRef.current && !contactRef.current.contains(event.target as Node)) {
        setShowHeaderContact(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowHeaderContact(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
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
            <MapPin size={11} />
            BANGALORE, INDIA
          </span>
        </div>
      </a>

      <div className="header-right">
        <span className="header-location desktop-location">
          <MapPin size={13} />
          BANGALORE, INDIA
        </span>

        <button
          className="theme-toggle"
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <div className="header-contact-wrap" ref={contactRef}>
          <button
            className="header-contact"
            type="button"
            aria-expanded={showHeaderContact}
            aria-controls="header-contact-reveal"
            onClick={() => setShowHeaderContact((visible) => !visible)}
          >
            LET'S TALK
            <ArrowUpRight size={14} />
          </button>

          <AnimatePresence initial={false}>
            {showHeaderContact && (
              <motion.div
                id="header-contact-reveal"
                className="contact-reveal header-contact-reveal"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{
                  duration: 0.28,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <a href="tel:+919324532957">
                  <Phone size={15} />
                  <span>+91 93245 32957</span>
                </a>

                <a href="mailto:smazhar536@gmail.com">
                  <Mail size={15} />
                  <span>smazhar536@gmail.com</span>
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}

export default Topbar;
