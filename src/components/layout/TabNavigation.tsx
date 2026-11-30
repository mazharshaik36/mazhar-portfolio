
import { motion } from 'framer-motion';
import { tabs, type Tab } from '../../data/portfolio';

type TabNavigationProps = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
};

function TabNavigation({
  activeTab,
  onTabChange,
}: TabNavigationProps) {
  return (
    <nav className="tab-bar" aria-label="Portfolio sections">
      <div className="tab-list">
        {tabs.map((tab) => (
          <button
            key={tab}
            className={`tab-button ${activeTab === tab ? 'active' : ''}`}
            onClick={() => onTabChange(tab)}
          >
            {tab}
            {activeTab === tab && (
              <motion.span
                layoutId="tab-indicator"
                className="tab-indicator"
              />
            )}
          </button>
        ))}
      </div>

      <span className="content-counter">
        0{tabs.indexOf(activeTab) + 1} / 05
      </span>
    </nav>
  );
}

export default TabNavigation;
