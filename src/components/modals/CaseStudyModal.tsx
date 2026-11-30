
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Code2,
  Layers3,
  ShieldCheck,
  X,
} from 'lucide-react';

import { caseStudies, projects } from '../../data/portfolio';

type CaseStudyModalProps = {
  showCaseStudy: boolean;
  onClose: () => void;
  selectedProject: number;
  onSelectProject: (index: number) => void;
  activeCaseStudySection: number;
  onSelectSection: (index: number) => void;
};

function CaseStudyModal({
  showCaseStudy,
  onClose,
  selectedProject,
  onSelectProject,
  activeCaseStudySection,
  onSelectSection,
}: CaseStudyModalProps) {
  const caseStudyCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showCaseStudy) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showCaseStudy, onClose]);

  useEffect(() => {
    if (showCaseStudy) {
      caseStudyCloseRef.current?.focus();
    }
  }, [showCaseStudy]);

  const activeCaseStudy = caseStudies[selectedProject];
  const activeProject = projects[selectedProject];
  const activeSection = activeCaseStudy.sections[activeCaseStudySection];

  return createPortal(
    <AnimatePresence>
      {showCaseStudy && (
        <motion.div
          key="case-study-overlay"
          className="case-study-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.section
            className="case-study-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="case-study-title"
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="case-study-header">
              <div className="case-study-brand">
                <span className="case-study-brand-icon">
                  <Layers3 size={20} />
                </span>
                <span className="card-kicker">PROJECT CASE STUDY</span>
              </div>

              <div className="case-study-project-timeline">
                {projects.map((project, index) => (
                  <button
                    key={project.name}
                    type="button"
                    className={`case-study-timeline-item ${
                      selectedProject === index ? 'active' : ''
                    }`}
                    aria-label={`View project ${index + 1}: ${project.name}`}
                    aria-current={selectedProject === index ? 'step' : undefined}
                    onClick={() => onSelectProject(index)}
                  >
                    <span className="case-study-timeline-label">
                      <strong>0{index + 1}</strong>
                      <span>{project.name}</span>
                    </span>
                    <span className="case-study-timeline-line" />
                  </button>
                ))}
              </div>

              <button
                ref={caseStudyCloseRef}
                type="button"
                className="case-study-close"
                onClick={onClose}
                aria-label="Close case study"
              >
                <X size={21} />
              </button>
            </header>

            <div className="case-study-hero">
              <div className="case-study-hero-copy">
                <span className="section-kicker">
                  {activeCaseStudy.client}
                </span>

                <h1 id="case-study-title">
                  {activeCaseStudy.project}
                  <span>.</span>
                </h1>

                <p>{activeCaseStudy.intro}</p>

                <div className="case-study-meta">
                  <span>
                    <BriefcaseBusiness size={14} />
                    {activeCaseStudy.employer}
                  </span>

                  <span>
                    <Code2 size={14} />
                    Backend Engineering
                  </span>
                </div>
              </div>

              <div className="case-study-tech-panel">
                <span className="card-kicker">TECHNOLOGY ECOSYSTEM</span>
                <div className="case-study-tech-grid">
                  {activeProject.stack.map((item) => (
                    <span className="case-study-tech-item" key={item}>
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="case-study-workspace">
              <aside className="case-study-sidebar">
                <span className="card-kicker">EXPLORE PROJECT</span>

                <div className="case-study-navigation">
                  {activeCaseStudy.sections.map((section, index) => (
                    <button
                      key={section.title}
                      type="button"
                      className={
                        activeCaseStudySection === index
                          ? 'case-study-nav-item active'
                          : 'case-study-nav-item'
                      }
                      aria-current={
                        activeCaseStudySection === index ? 'step' : undefined
                      }
                      onClick={() => onSelectSection(index)}
                    >
                      <span className="case-study-nav-number">
                        0{index + 1}
                      </span>

                      <span>{section.title}</span>

                      <ArrowUpRight size={15} />
                    </button>
                  ))}
                </div>

                <div className="case-study-sidebar-note">
                  <ShieldCheck size={19} />
                  <p>
                    Project information is presented at a high level and excludes
                    confidential implementation details.
                  </p>
                </div>
              </aside>

              <main className="case-study-detail">
                <div className="case-study-detail-inner">
                  <div className="case-study-detail-top">
                    <span className="section-kicker">
                      SECTION 0{activeCaseStudySection + 1} / 04
                    </span>

                    <span className="case-study-detail-company">
                      {activeCaseStudy.employer}
                    </span>
                  </div>

                  <h2>
                    {activeSection.title}
                    <span>.</span>
                  </h2>

                  <p className="case-study-detail-subtitle">
                    {activeSection.subtitle}
                  </p>

                  <div className="case-study-points">
                    {activeSection.points.map((point, index) => (
                      <article className="case-study-point" key={point}>
                        <span className="case-study-point-number">
                          0{index + 1}
                        </span>
                        <p>{point}</p>
                        <ShieldCheck size={17} />
                      </article>
                    ))}
                  </div>

                  <div className="case-study-section-controls">
                    <button
                      type="button"
                      disabled={activeCaseStudySection === 0}
                      onClick={() =>
                        onSelectSection(activeCaseStudySection - 1)
                      }
                    >
                      Previous section
                    </button>

                    <button
                      type="button"
                      disabled={
                        activeCaseStudySection ===
                        activeCaseStudy.sections.length - 1
                      }
                      onClick={() =>
                        onSelectSection(activeCaseStudySection + 1)
                      }
                    >
                      Next section <ArrowUpRight size={15} />
                    </button>
                  </div>
                </div>
              </main>
            </div>

            <footer className="case-study-footer">
              <span>MAZHAR HUSSAIN SHAIK</span>
              <span>PROFESSIONAL EXPERIENCE</span>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export default CaseStudyModal;
