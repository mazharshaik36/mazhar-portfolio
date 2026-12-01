import { AnimatePresence, motion } from 'framer-motion';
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

import { experience, projects, skillGroups, type Tab } from '../../data/portfolio';

type TabContentProps = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;

  selectedProject: number;
  onSelectProject: (index: number) => void;
  onOpenCaseStudy: () => void;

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
  const ProjectIcon = activeProject.icon;

  return (
    <div className="panel-content">
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'Overview' && (
          <motion.div
            key="overview"
            className="tab-view"
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.18 }}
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

              <button className="text-action" onClick={() => onTabChange('Experience')}>
                Explore professional experience <ArrowUpRight size={15} />
              </button>
            </div>
          </motion.div>
        )}

        {activeTab === 'Expertise' && (
          <motion.div
            key="expertise"
            className="tab-view expertise-view"
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.18 }}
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

                    <div className="skill-pills">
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
            className="tab-view"
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.18 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">04 / SELECTED WORK</span>

                <h2>
                  Engineering across
                  <br />
                  <span>different domains.</span>
                </h2>
              </div>

              <BriefcaseBusiness className="intro-spark" size={27} />
            </div>

            <p className="panel-lead">
              Selected platforms from my professional experience. Project details are presented at a
              high level.
            </p>

            <div className="project-explorer">
              <div className="project-selector">
                {projects.map((project, index) => (
                  <button
                    key={project.name}
                    type="button"
                    className={`project-select ${selectedProject === index ? 'selected' : ''}`}
                    onMouseDown={(event) => event.preventDefault()}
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

              <div className={`project-detail ${activeProject.color}`}>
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

                <h3>{activeProject.name}</h3>

                <p>{activeProject.description}</p>

                <div className="project-stack">
                  {activeProject.stack.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>

                <button className="text-action case-study-trigger" onClick={onOpenCaseStudy}>
                  Explore case study <ArrowUpRight size={16} />
                </button>
              </div>
            </div>

            <div className="project-disclaimer">
              PROJECT SUMMARIES ARE HIGH-LEVEL AND EXCLUDE CONFIDENTIAL IMPLEMENTATION DETAILS.
            </div>
          </motion.div>
        )}

        {activeTab === 'Education' && (
          <motion.div
            key="education"
            className="tab-view"
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.18 }}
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

                  <span className="education-year">2012</span>
                </div>

                <span className="card-kicker">ACADEMIC QUALIFICATION</span>

                <h3>B.Tech</h3>

                <h4>Computer Science and Engineering</h4>

                <p className="education-institution">Madina Engineering College</p>

                <div className="education-meta">
                  <span>Undergraduate Degree</span>
                  <span>2012</span>
                </div>
              </article>

              <article className="education-card certification-card">
                <div className="education-card-top">
                  <div className="education-icon">
                    <Award size={23} />
                  </div>

                  <span className="education-year">2021 – 2023</span>
                </div>

                <span className="card-kicker">PROFESSIONAL CERTIFICATION</span>

                <h3>MuleSoft Certified Developer</h3>

                <h4>Level 1 · MCD</h4>

                <p className="education-institution">Issued by MuleSoft</p>

                <div className="education-meta">
                  <span>Certification Period</span>
                  <span>Apr '21 – Apr '23</span>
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
            className="tab-view"
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -7 }}
            transition={{ duration: 0.18 }}
          >
            <div className="section-intro">
              <div>
                <span className="section-kicker">02 / CAREER JOURNEY</span>

                <h2>
                  Experience that
                  <br />
                  <span>keeps compounding.</span>
                </h2>
              </div>

              <BriefcaseBusiness className="intro-spark" size={27} />
            </div>

            <p className="panel-lead">
              A progression through backend engineering, enterprise integrations, application
              support and test automation.
            </p>

            <div className="experience-explorer">
              <div className="experience-list">
                {experience.map((job, index) => (
                  <button
                    key={job.company}
                    type="button"
                    className={`experience-select ${selectedJob === index ? 'selected' : ''}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onSelectJob(index)}
                  >
                    <span className="experience-number">0{index + 1}</span>

                    <span>
                      {job.company}
                      <small>{job.period}</small>
                    </span>

                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </div>

              <article className="experience-detail">
                <span className="card-kicker">{activeJob.period}</span>

                <h3>{activeJob.role}</h3>

                <h4>{activeJob.company}</h4>

                <div className="experience-project">{activeJob.project}</div>

                <p>{activeJob.description}</p>

                <ul>
                  {activeJob.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>

                <div className="project-stack">
                  {activeJob.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </article>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default TabContent;
