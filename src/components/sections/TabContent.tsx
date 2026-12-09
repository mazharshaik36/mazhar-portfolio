import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import DetailModal from '../modals/DetailModal';
import {
  ArrowUpRight,
  Award,
  BriefcaseBusiness,
  Code2,
  Database,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
} from 'lucide-react';

import {
  education,
  certifications,
  experience,
  projects,
  projectCapabilities,
  skillGroups,
  type Tab,
} from '../../data/portfolio';

const [certification] = certifications;

type TabContentProps = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;

  selectedProject: number;
  onSelectProject: (index: number) => void;
  onOpenCaseStudy: (projectIndex: number) => void;

  selectedJob: number;
  onSelectJob: (index: number) => void;

  activeProject: (typeof projects)[number];
  activeJob: (typeof experience)[number];
};

function TabContent({
  activeTab,
  onTabChange,
  selectedProject,
  onSelectProject,
  onOpenCaseStudy,
  selectedJob,
  onSelectJob,
  activeProject,
  activeJob,
}: TabContentProps) {
  const reduceMotion = useReducedMotion();
  const [experienceOpen, setExperienceOpen] = useState(false);
  const [expertiseIndex, setExpertiseIndex] = useState<number | null>(null);
  const [previousTab, setPreviousTab] = useState(activeTab);

  if (previousTab !== activeTab) {
    setPreviousTab(activeTab);
    if (activeTab !== 'Experience') setExperienceOpen(false);
    if (activeTab !== 'Expertise') setExpertiseIndex(null);
  }

  const ProjectIcon = activeProject.icon;
  const projectExperience = experience.find((job) => job.caseStudyId === activeProject.id);
  const projectCapability = projectCapabilities[activeProject.id];

  const relatedProjectIndex = activeJob.caseStudyId
    ? projects.findIndex((project) => project.id === activeJob.caseStudyId)
    : -1;

  const relatedProject = relatedProjectIndex >= 0 ? projects[relatedProjectIndex] : undefined;
  return (
    <div
      className="panel-content"
      id="portfolio-tab-panel"
      role="tabpanel"
      aria-labelledby={`portfolio-tab-${activeTab.toLowerCase()}`}
      tabIndex={0}
    >
      <>
        {activeTab === 'Overview' && (
          <motion.div
            key="overview"
            className="tab-view overview-view"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">01 / THE ENGINEER</span>
                <h2>
                  Building beyond
                  <br />
                  <span>the endpoint.</span>
                </h2>
              </div>
              <Sparkles className="intro-spark" size={27} />
            </div>

            <p className="overview-copy">
              I design and build scalable backend systems that connect products, people and business
              workflows. My expertise spans{' '}
              <strong>backend architecture, distributed systems and service integration</strong>,
              with a focus on engineering quality, technical ownership and reliable delivery.
            </p>

            <div className="overview-grid">
              <article className="overview-card featured-card">
                <span className="card-kicker">CORE SPECIALIZATION</span>

                <div className="featured-icon">
                  <Code2 size={21} />
                </div>

                <h3>Node.js ecosystem</h3>

                <p>
                  Designing and developing production-ready backend services using Node.js, NestJS,
                  Express.js and TypeScript.
                </p>

                <div className="mini-tags">
                  <span>Node.js</span>
                  <span>NestJS</span>
                  <span>TypeScript</span>
                </div>
              </article>

              <article className="overview-card">
                <span className="card-kicker">ARCHITECTURE</span>

                <div className="small-card-icon">
                  <Workflow size={19} />
                </div>

                <h3>Distributed systems</h3>

                <p>Microservices, asynchronous workflows and event-driven architecture.</p>
              </article>

              <article className="overview-card">
                <span className="card-kicker">DATA & SCALE</span>

                <div className="small-card-icon">
                  <Database size={19} />
                </div>

                <h3>Data engineering</h3>

                <p>Data modeling, aggregation pipelines, query optimization and caching.</p>
              </article>

              <article className="overview-card">
                <span className="card-kicker">ENGINEERING QUALITY</span>

                <div className="small-card-icon">
                  <ShieldCheck size={19} />
                </div>

                <h3>Security & testing</h3>

                <p>
                  Authentication, authorization, automated testing and secure, reliable API
                  delivery.
                </p>
              </article>
            </div>

            <div className="overview-bottom">
              <div>
                <span className="card-kicker">INDUSTRIES</span>

                <div className="industry-list">
                  <span>Digital Banking</span>
                  <span>EdTech & eCommerce</span>
                  <span>Enterprise</span>
                </div>
              </div>

              <button
                className="text-action"
                type="button"
                onClick={() => {
                  onTabChange('Experience');

                  document.getElementById('portfolio-tab-experience')?.focus();
                }}
              >
                Explore professional experience <ArrowUpRight size={15} />
              </button>
            </div>
          </motion.div>
        )}

        {activeTab === 'Expertise' && (
          <motion.div
            key="expertise"
            className="tab-view expertise-view"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">03 / TECHNICAL CAPABILITIES</span>

                <h2>
                  Engineering capabilities
                  <br />
                  <span>for scalable systems.</span>
                </h2>
              </div>

              <Terminal className="intro-spark" size={27} aria-hidden="true" />
            </div>

            <p className="panel-lead">
              Technical expertise spanning backend architecture, distributed systems, cloud
              infrastructure, data engineering and secure, reliable software delivery.
            </p>

            <div className="expertise-grid">
              {skillGroups.map((group, index) => {
                const Icon = group.icon;

                return (
                  <article className="expertise-card" key={group.title}>
                    <div className="expertise-card-head">
                      <span className="expertise-icon">
                        <Icon size={18} aria-hidden="true" />
                      </span>

                      <span className="card-number" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <h3>{group.title}</h3>

                    <p className="expertise-description">{group.description}</p>

                    <button
                      type="button"
                      className="expertise-preview"
                      aria-haspopup="dialog"
                      aria-label={`View all ${group.skills.length} skills in ${group.title}`}
                      onClick={() => setExpertiseIndex(index)}
                    >
                      <span>{group.skills.slice(0, 2).join(' · ')}</span>
                      <span className="expertise-preview-count">
                        +{group.skills.length - 2}
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </span>
                    </button>

                    <div className="skill-pills desktop-expanded">
                      {group.skills.map((skill) => (
                        <span key={skill}>{skill}</span>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </motion.div>
        )}

        {activeTab === 'Projects' && (
          <motion.div
            key="projects"
            className="tab-view projects-view"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">04 / SELECTED WORK</span>

                <h2>
                  Backend engineering
                  <br />
                  <span>in practice.</span>
                </h2>
              </div>

              <BriefcaseBusiness className="intro-spark" size={27} />
            </div>

            <p className="panel-lead">
              Selected professional projects demonstrating backend architecture, distributed
              systems, enterprise integration and technical leadership.
            </p>

            <div className="project-explorer">
              <div
                className="project-selector"
                role="group"
                aria-label="Select professional project"
              >
                {projects.map((project, index) => (
                  <button
                    key={project.name}
                    type="button"
                    className={`project-select ${selectedProject === index ? 'selected' : ''}`}
                    aria-pressed={selectedProject === index}
                    aria-controls="selected-project-detail"
                    onClick={() => onSelectProject(index)}
                  >
                    <span className="project-select-number">0{index + 1}</span>

                    <span className="project-select-name">
                      {project.name}
                      <small>{project.category}</small>
                    </span>

                    <ArrowUpRight size={16} />
                  </button>
                ))}
              </div>

              <article
                id="selected-project-detail"
                className={`project-detail ${activeProject.color}`}
                aria-labelledby="selected-project-title"
              >
                <div className="project-detail-top">
                  <span className="card-kicker">{activeProject.client}</span>

                  <span className="project-live-mark">
                    <span /> PROFESSIONAL PROJECT
                  </span>
                </div>

                <div className="project-large-icon">
                  <ProjectIcon size={29} />
                </div>

                <span className="project-category">{activeProject.category}</span>

                <h3 id="selected-project-title">{activeProject.name}</h3>

                {projectExperience && (
                  <div className="project-role-context">
                    <strong>{projectExperience.role}</strong>
                    <span>{projectExperience.company}</span>
                  </div>
                )}

                <p>{activeProject.description}</p>

                <div className="project-engineering-highlights">
                  <h4 className="card-kicker">ENGINEERING HIGHLIGHTS</h4>
                  <ul>
                    {projectCapability.highlights.map((highlight) => (
                      <li key={highlight}>{highlight}</li>
                    ))}
                  </ul>
                </div>

                <div className="project-stack">
                  {activeProject.stack.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>

                <button
                  className="text-action case-study-trigger"
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => onOpenCaseStudy(selectedProject)}
                >
                  Explore case study <ArrowUpRight size={16} aria-hidden="true" />
                </button>
              </article>
            </div>

            <div className="project-disclaimer">
              PROJECT SUMMARIES ARE HIGH-LEVEL AND EXCLUDE CONFIDENTIAL IMPLEMENTATION DETAILS.
            </div>
          </motion.div>
        )}

        {activeTab === 'Education' && (
          <motion.div
            key="education"
            className="tab-view education-view"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">05 / ACADEMIC BACKGROUND</span>

                <h2>
                  Education &<br />
                  <span>certifications.</span>
                </h2>
              </div>

              <GraduationCap className="intro-spark" size={27} />
            </div>

            <p className="panel-lead">
              Academic foundation and professional certification supporting my journey in software
              engineering and enterprise development.
            </p>

            <div className="education-grid">
              <article className="education-card">
                <div className="education-card-top">
                  <div className="education-icon">
                    <GraduationCap size={23} />
                  </div>

                  <span className="education-year">{education.completedYear}</span>
                </div>

                <span className="card-kicker">ACADEMIC QUALIFICATION</span>

                <h3>{education.degree}</h3>

                <h4>{education.field}</h4>

                <p className="education-institution">{education.institution}</p>

                <div className="education-meta">
                  <span>Undergraduate Degree</span>
                  <span>{education.completedYear}</span>
                </div>
              </article>

              <article className="education-card certification-card">
                <div className="education-card-top">
                  <div className="education-icon">
                    <Award size={23} />
                  </div>

                  <span className="education-year">
                    {certification.validFrom.slice(-4)} – {certification.validThrough.slice(-4)}
                  </span>
                </div>

                <span className="card-kicker">PROFESSIONAL CERTIFICATION</span>

                <h3>{certification.name}</h3>

                <h4>{certification.level}</h4>

                <p className="education-institution">Issued by {certification.issuer}</p>

                <div className="education-meta">
                  <span>Certification Period</span>
                  <span>
                    {certification.validFrom} – {certification.validThrough}
                  </span>
                </div>
              </article>
            </div>

            <div className="education-note">
              <Sparkles size={16} />

              <span>
                Combining academic fundamentals with industry-recognized technical expertise.
              </span>
            </div>
          </motion.div>
        )}

        {activeTab === 'Experience' && (
          <motion.div
            key="experience"
            className="tab-view experience-view"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}

            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">02 / CAREER JOURNEY</span>

                <h2>
                  Engineering experience
                  <br />
                  <span>across industries.</span>
                </h2>
              </div>

              <BriefcaseBusiness className="intro-spark" size={27} aria-hidden="true" />
            </div>

            <p className="panel-lead">
              A career spanning backend engineering, distributed systems, enterprise integrations
              and technical leadership, built on a foundation of technical support and automation.
            </p>

            <div className="experience-explorer">
              {/* Desktop company selector */}
              <div
                className="experience-list"
                role="group"
                aria-label="Select professional experience"
              >
                {experience.map((job, index) => (
                  <button
                    key={job.company}
                    type="button"
                    className={`experience-select ${selectedJob === index ? 'selected' : ''}`}
                    aria-pressed={selectedJob === index}
                    aria-controls="experience-detail"
                    onClick={() => onSelectJob(index)}
                  >
                    <span className="experience-number" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <span className="experience-company">
                      {job.company}
                      <small>{job.period}</small>
                    </span>

                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>

              {/* Mobile company selector */}
              <div className="experience-mobile-selector">
                <div className="experience-selector-head">
                  <label htmlFor="experience-company-select">Select company</label>

                  <span className="experience-selection-count" aria-hidden="true">
                    {String(selectedJob + 1).padStart(2, '0')}
                    {' / '}
                    {String(experience.length).padStart(2, '0')}
                  </span>
                </div>

                <select
                  id="experience-company-select"
                  className="experience-dropdown"
                  value={selectedJob}
                  aria-controls="experience-detail"
                  onChange={(event) => onSelectJob(Number(event.target.value))}
                >
                  {experience.map((job, index) => (
                    <option key={job.company} value={index}>
                      {job.company}
                    </option>
                  ))}
                </select>

                <div className="experience-selection-meta">
                  <span>{activeJob.role}</span>
                  <span>{activeJob.period}</span>
                </div>
              </div>

              {/* Professional experience detail */}
              <article
                id="experience-detail"
                className="experience-detail"
                aria-labelledby="experience-role"
              >
                <header className="experience-detail-header">
                  <span className="card-kicker">{activeJob.period}</span>

                  <h3 id="experience-role">{activeJob.role}</h3>

                  <p className="experience-employer">{activeJob.company}</p>
                </header>

                <div className="experience-context">
                  <h4 className="experience-project">{activeJob.project}</h4>

                  <p className="experience-description">{activeJob.description}</p>
                </div>

                <div className="desktop-experience-summary">
                  <h4 className="experience-section-label">Key highlights</h4>
                  <ul className="summary-highlights">
                    {(selectedJob === 1
                      ? [
                          activeJob.contributions[0],
                          activeJob.contributions[2],
                          activeJob.contributions[3],
                        ]
                      : selectedJob === 0
                        ? [
                            activeJob.contributions[0],
                            activeJob.contributions[2],
                            activeJob.contributions[6],
                          ]
                        : selectedJob === 2
                          ? [
                              activeJob.contributions[0],
                              activeJob.contributions[1],
                              activeJob.contributions[6],
                            ]
                          : activeJob.contributions.slice(0, 3)
                    ).map((item) => (
                      <li key={item.title}>{item.title}</li>
                    ))}
                  </ul>

                  <h4 className="experience-section-label">Core technologies</h4>
                  <div className="experience-stack">
                    {activeJob.tags.slice(0, 4).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                    {activeJob.tags.length > 4 && <span>+{activeJob.tags.length - 4} more</span>}
                  </div>

                  <button
                    type="button"
                    className="text-action detail-trigger"
                    aria-haspopup="dialog"
                    onClick={() => setExperienceOpen(true)}
                  >
                    View detailed experience
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>

                {/* Structured professional contributions */}
                <section
                  className="experience-contributions desktop-expanded"
                  aria-labelledby="experience-contributions-heading"
                >
                  <h4 id="experience-contributions-heading" className="experience-section-label">
                    Key contributions
                  </h4>

                  <ul className="experience-contribution-list">
                    {activeJob.contributions.map((contribution) => (
                      <li key={contribution.title} className="experience-contribution">
                        <h5>{contribution.title}</h5>

                        <p>{contribution.description}</p>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Technology ecosystem */}
                <section
                  className="experience-technologies desktop-expanded"
                  aria-labelledby="experience-technologies-heading"
                >
                  <h4 id="experience-technologies-heading" className="experience-section-label">
                    Technology ecosystem
                  </h4>

                  <div className="experience-stack">
                    {activeJob.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </section>

                {/* Related professional case study */}
                {relatedProject && (
                  <div className="experience-case-study">
                    <span className="experience-section-label">Related case study</span>

                    <button
                      type="button"
                      className="text-action experience-case-study-trigger"
                      aria-haspopup="dialog"
                      onClick={() => onOpenCaseStudy(relatedProjectIndex)}
                    >
                      Explore {relatedProject.name} case study
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </article>
            </div>
          </motion.div>
        )}
      </>

      {activeTab === 'Experience' && experienceOpen && (
        <DetailModal
          title={activeJob.role}
          subtitle={`${activeJob.company} · ${activeJob.period}`}
          onClose={() => setExperienceOpen(false)}
        >
          <h3>{activeJob.project}</h3>
          <p>{activeJob.description}</p>

          <h3 className="detail-section-title">Key contributions</h3>
          <div className="detail-contributions">
            {activeJob.contributions.map((item) => (
              <article key={item.title}>
                <h4>{item.title}</h4>
                <p>{item.description}</p>
              </article>
            ))}
          </div>

          <h3 className="detail-section-title">Technology ecosystem</h3>
          <div className="experience-stack">
            {activeJob.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </DetailModal>
      )}

      {activeTab === 'Expertise' && expertiseIndex !== null && (
        <DetailModal
          title={skillGroups[expertiseIndex].title}
          subtitle={`${skillGroups[expertiseIndex].skills.length} technical skills`}
          onClose={() => setExpertiseIndex(null)}
        >
          <p>{skillGroups[expertiseIndex].description}</p>
          <div className="detail-section-title">Technical capabilities</div>
          <div className="experience-stack">
            {skillGroups[expertiseIndex].skills.map((skill) => (
              <span key={skill}>{skill}</span>
            ))}
          </div>
        </DetailModal>
      )}
    </div>
  );
}

export default TabContent;
