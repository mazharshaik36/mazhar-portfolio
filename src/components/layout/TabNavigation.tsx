import { useEffect, useRef, type KeyboardEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { tabs, type Tab } from '../../data/portfolio';

type TabNavigationProps = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
};

function TabNavigation({
  activeTab,
  onTabChange,
}: TabNavigationProps) {
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const list = listRef.current;
    const button = buttonRefs.current[tabs.indexOf(activeTab)];

    if (!list || !button) return;

    const listRect = list.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();

    if (buttonRect.left < listRect.left) {
      list.scrollLeft -= listRect.left - buttonRect.left;
    } else if (buttonRect.right > listRect.right) {
      list.scrollLeft += buttonRect.right - listRect.right;
    }
  }, [activeTab]);

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % tabs.length;
        break;

      case 'ArrowLeft':
        nextIndex = (index - 1 + tabs.length) % tabs.length;
        break;

      case 'Home':
        nextIndex = 0;
        break;

      case 'End':
        nextIndex = tabs.length - 1;
        break;

      default:
        return;
    }

    event.preventDefault();

    onTabChange(tabs[nextIndex]);
    buttonRefs.current[nextIndex]?.focus({
      preventScroll: true
    });
  };

  return (
    <nav className="tab-bar" aria-label="Portfolio sections">
      <div
        ref={listRef}
        className="tab-list"
        role="tablist"
        aria-label="Portfolio sections"
        aria-orientation="horizontal"
      >
        {tabs.map((tab, index) => {
          const selected = activeTab === tab;

          return (
            <button
              key={tab}
              ref={(element) => {
                buttonRefs.current[index] = element;
              }}
              id={`portfolio-tab-${tab.toLowerCase()}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="portfolio-tab-panel"
              tabIndex={selected ? 0 : -1}
              className={`tab-button ${selected ? 'active' : ''}`}
              onClick={() => onTabChange(tab)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab}

              {selected && (
                <motion.span
                  layoutId={reduceMotion ? undefined : 'tab-indicator'}
                  className="tab-indicator"
                  aria-hidden="true"
                  transition={{ duration: reduceMotion ? 0 : 0.18 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <span className="content-counter" aria-hidden="true">
        {String(tabs.indexOf(activeTab) + 1).padStart(2, '0')}
        {' / '}
        {String(tabs.length).padStart(2, '0')}
      </span>
    </nav>
  );
}

export default TabNavigation;
