import { useEffect, useState } from 'react';
import type { CapturedEvent, Project } from '../shared/analytics';
import { updateAnalyticsLocation } from './analytics/tracker';
import PrivacyControls from './analytics/PrivacyControls';
import { experience, projects, tabs, type Tab } from './data/portfolio';

import Topbar from './components/layout/Topbar';
import ProfilePanel from './components/layout/ProfilePanel';
import TabNavigation from './components/layout/TabNavigation';
import ContentFooter from './components/layout/ContentFooter';

import TabContent from './components/sections/TabContent';
import CaseStudyModal from './components/modals/CaseStudyModal';

function getTabFromHash(): Tab {
  const hash = window.location.hash.slice(1).toLowerCase();

  return tabs.find((tab) => tab.toLowerCase() === hash)
    ?? 'Overview';
}

function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return localStorage.getItem('portfolio-theme') === 'light' ? 'light' : 'dark';
  });

  const [activeTab, setActiveTab] = useState<Tab>(getTabFromHash);
  const [selectedProject, setSelectedProject] = useState(0);
  const [selectedJob, setSelectedJob] = useState(0);
  const [showCaseStudy, setShowCaseStudy] = useState(false);
  const [activeCaseStudySection, setActiveCaseStudySection] = useState(0);

  // Apply and persist theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('portfolio-theme', theme);
  }, [theme]);

  // Prevent background scrolling while the case study modal is open
  useEffect(() => {
    if (!showCaseStudy) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [showCaseStudy]);

  // Synchronize browser history and direct section links
  useEffect(() => {
    const syncNavigation = () => {
      setActiveTab(getTabFromHash());
      setShowCaseStudy(false);
    };

    window.addEventListener('popstate', syncNavigation);
    window.addEventListener('hashchange', syncNavigation);

    return () => {
      window.removeEventListener('popstate', syncNavigation);
      window.removeEventListener('hashchange', syncNavigation);
    };
  }, []);

  // Handle tab navigation
  const handleTabChange = (tab: Tab) => {
    const hash = `#${tab.toLowerCase()}`;

    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }

    setActiveTab(tab);
    setShowCaseStudy(false);
  };

  // Handle project selection
  const handleSelectProject = (index: number) => {
    setSelectedProject(index);
    setActiveCaseStudySection(0);
  };

  // Open a case study from Projects or Experience
  const handleOpenCaseStudy = (projectIndex: number = selectedProject) => {
    if (!Number.isInteger(projectIndex) || projectIndex < 0 || projectIndex >= projects.length) {
      return;
    }

    setSelectedProject(projectIndex);
    setActiveCaseStudySection(0);
    setShowCaseStudy(true);
  };

  const activeProject = projects[selectedProject];
  const activeJob = experience[selectedJob];

  useEffect(() => {
    updateAnalyticsLocation(
      activeTab.toLowerCase() as CapturedEvent['section'],
      activeTab === 'Projects' || showCaseStudy ? (activeProject.id as Project) : undefined,
    );
  }, [activeTab, activeProject.id, showCaseStudy]);

  return (
    <main className="portfolio-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <Topbar
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
      />

      <section className="dashboard" id="home">
        <ProfilePanel />

        <section className="content-panel">
          <TabNavigation activeTab={activeTab} onTabChange={handleTabChange} />

          <TabContent
            activeTab={activeTab}
            onTabChange={handleTabChange}
            selectedProject={selectedProject}
            onSelectProject={handleSelectProject}
            onOpenCaseStudy={handleOpenCaseStudy}
            selectedJob={selectedJob}
            onSelectJob={setSelectedJob}
            activeProject={activeProject}
            activeJob={activeJob}
          />

          <CaseStudyModal
            showCaseStudy={showCaseStudy}
            onClose={() => setShowCaseStudy(false)}
            selectedProject={selectedProject}
            onSelectProject={handleSelectProject}
            activeCaseStudySection={activeCaseStudySection}
            onSelectSection={setActiveCaseStudySection}
          />

          <ContentFooter />
          <PrivacyControls />
        </section>
      </section>
    </main>
  );
}

export default App;
