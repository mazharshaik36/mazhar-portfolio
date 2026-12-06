
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Code2,
  Layers3,
  ShieldCheck,
  X,
} from 'lucide-react';

import { caseStudies, projects, experience, projectCapabilities } from '../../data/portfolio';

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const caseStudyCloseRef = useRef<HTMLButtonElement>(null);
  const detailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!showCaseStudy) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement as HTMLElement | null;

    dialog.showModal();
    caseStudyCloseRef.current?.focus();

    return () => {
      dialog.close();
      previousFocus?.focus({ preventScroll: true });
    };
  }, [showCaseStudy]);

  useEffect(() => {
    detailRef.current?.scrollTo({ top: 0 });
  }, [selectedProject, activeCaseStudySection, showCaseStudy]);

  const activeCaseStudy = caseStudies[selectedProject];
  const activeProject = projects[selectedProject];
  const sections = [
    ...activeCaseStudy.sections,
    {
      title: 'Technologies',
      subtitle: 'PROJECT TECHNOLOGY ECOSYSTEM',
      points: [],
    },
  ];
  const activeSection = sections[activeCaseStudySection] ?? sections[0];
  const isTechnologySection =
    activeCaseStudySection === sections.length - 1;
  const activeExperience = experience.find(
    (job) => job.caseStudyId === activeProject.id
  );
  const capability = projectCapabilities[activeProject.id];

  if (!showCaseStudy) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="case-study-modal case-study-native"
      aria-labelledby="case-study-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="case-study-native-inner">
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
                className="dialog-close"
                onClick={onClose}
                aria-label="Close case study"
              >
                <X size={21} aria-hidden="true" />
              </button>
            </header>

            <div className="case-study-hero">
              <div className="case-study-hero-copy">
                <span className="section-kicker">
                  {activeCaseStudy.client}
                </span>

                <h2 id="case-study-title">
                  {activeCaseStudy.project}
                  <span>.</span>
                </h2>

                <p>{activeCaseStudy.intro}</p>

                <div className="case-study-meta">
                  <span>
                    <BriefcaseBusiness size={14} />
                    {activeExperience?.company ?? activeCaseStudy.employer}
                  </span>

                  <span>
                    <Code2 size={14} />
                    {activeExperience?.role ?? 'Backend Engineering'}
                  </span>

                  <span className="case-study-focus">
                    {capability.focus}
                  </span>
                </div>
              </div>

              <div className="case-study-tech-panel">
                <span className="card-kicker">CORE TECHNOLOGIES</span>
                <div className="case-study-tech-grid">
                  {activeProject.stack.map((item) => (
                    <span className="case-study-tech-item" key={item}>
                      {item}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  className="text-action case-study-tech-link"
                  onClick={() => onSelectSection(activeCaseStudy.sections.length)}
                >
                  Full technology ecosystem
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="case-study-workspace">
              <aside className="case-study-sidebar">
                <span className="card-kicker">EXPLORE PROJECT</span>

                <div className="case-study-navigation">
                  {sections.map((section, index) => (
                    <button
                      key={section.title}
                      type="button"
                      className={
                        activeCaseStudySection === index
                          ? 'case-study-nav-item dialog-selection active'
                          : 'case-study-nav-item dialog-selection'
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

              <section ref={detailRef} className="case-study-detail" aria-label="Case study section">
                <div className="case-study-detail-inner">
                  <div className="case-study-detail-top">
                    <span className="section-kicker">
                      SECTION {String(activeCaseStudySection + 1).padStart(2, '0')}
                      {' / '}
                      {String(sections.length).padStart(2, '0')}
                    </span>

                    <span className="case-study-detail-company">
                      {activeCaseStudy.employer}
                    </span>
                  </div>

                  <h3 className="case-study-section-heading">
                    {activeSection.title}
                    <span>.</span>
                  </h3>

                  <p className="case-study-detail-subtitle">
                    {activeSection.subtitle}
                  </p>

                  {activeCaseStudySection === 0 && (
                    <figure className="case-study-architecture">
                      <figcaption>
                        <strong>Engineering capability map</strong>
                        <span>
                          Conceptual technology groupings, not production topology.
                        </span>
                      </figcaption>

                      <div className="architecture-capability-grid">
                        {capability.architecture.map((item) => (
                          <div className="architecture-capability" key={item.title}>
                            <strong>{item.title}</strong>
                            <span>{item.technologies}</span>
                          </div>
                        ))}
                      </div>
                    </figure>
                  )}

                  {isTechnologySection ? (
                    <div className="case-study-full-tech-grid">
                      {(activeExperience?.tags ?? activeProject.stack).map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  ) : (
                  <div className="case-study-points">
                    {activeSection.points.map((point, index) => (
                      <article className="case-study-point" key={point}>
                        <span className="case-study-point-number">
                          0{index + 1}
                        </span>
                        <p>{point}</p>
                        <ShieldCheck size={17} aria-hidden="true" />
                      </article>
                    ))}
                  </div>

                  )}

                  <div className="case-study-section-controls">
                    <button
                      type="button"
                      className="dialog-action"
                      disabled={activeCaseStudySection === 0}
                      onClick={() =>
                        onSelectSection(activeCaseStudySection - 1)
                      }
                    >
                      Previous section
                    </button>

                    <button
                      type="button"
                      className="dialog-action"
                      disabled={
                        activeCaseStudySection ===
                        sections.length - 1
                      }
                      onClick={() =>
                        onSelectSection(activeCaseStudySection + 1)
                      }
                    >
                      Next section <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <footer className="case-study-footer">
              <span>MAZHAR HUSSAIN SHAIK</span>
              <span>PROFESSIONAL EXPERIENCE</span>
            </footer>
      </div>
    </dialog>,
    document.body
  );
}

export default CaseStudyModal;
