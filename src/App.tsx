import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Github,
  Linkedin,
  Mail,
  Phone,
  Moon,
  Sun,
  Terminal,
  Layers3,
  X,
  Database,
  Cloud,
  ShieldCheck,
  Cpu,
  BriefcaseBusiness,
  MapPin,
  Code2,
  Workflow,
  Sparkles,
  GraduationCap,
  Award,
} from 'lucide-react';

const experience = [
  {
    role: 'Senior Software Engineer',
    company: 'Synechron Technologies',
    period: 'Oct 2024 — May 2026',
    project: 'Business Online X · Digital Banking',
    description: 'Backend engineering for an overseas banking digital transformation platform.',
    points: [
      'Developed backend services and REST APIs using Node.js and NestJS.',
      'Designed MongoDB schemas and aggregation pipelines for transaction workflows.',
      'Built Kafka producers and consumers for asynchronous communication.',
      'Contributed to end-to-end regression automation using Playwright.',
      'Applied AI-assisted tools for code generation, refactoring, testing and error analysis.',
    ],
    tags: ['Node.js', 'NestJS', 'Kafka', 'MongoDB', 'Playwright'],
  },
  {
    role: 'Senior Software Engineer',
    company: 'Allen Digital',
    period: 'Aug 2022 — Sep 2024',
    project: 'Allen NEXT · Online Learning & eCommerce',
    description:
      'Backend development and team coordination for an online course commerce platform.',
    points: [
      'Led a cross-functional engineering team building backend capabilities.',
      'Designed a microservices-based backend using Node.js and Express.js.',
      'Developed REST APIs for frontend applications and internal services.',
      'Integrated Razorpay and HDFC payment gateways for online payment flows.',
    ],
    tags: ['Node.js', 'Express.js', 'Microservices', 'REST APIs', 'Payments'],
  },
  {
    role: 'Software Engineer',
    company: 'R STAR Technologies',
    period: 'Jun 2021 — Aug 2022',
    project: 'Emerson Electric · Enterprise Mobile Backend',
    description:
      'Backend services and enterprise integrations supporting Windows and iOS applications.',
    points: [
      'Developed backend services and REST APIs using Node.js and Express.js.',
      'Integrated services through Oracle Mobile Hub and Oracle Integration Cloud.',
      'Worked with Oracle Database as the data layer.',
      'Configured NGINX as a reverse proxy and used Apache JMeter for performance testing.',
    ],
    tags: ['Node.js', 'Express.js', 'Oracle', 'NGINX', 'JMeter'],
  },
  {
    role: 'Technical Support Engineer',
    company: 'Betsol Software India',
    period: 'Jul 2014 — Mar 2017',
    project: 'Arise Virtual Solutions · Application Support',
    description:
      'Application support with additional responsibility for Selenium-based automation.',
    points: [
      'Troubleshot VPN connectivity and Citrix-based application issues.',
      'Developed Selenium automation scripts for end-to-end workflows.',
      'Supported regression testing and repeatable validation.',
    ],
    tags: ['Selenium', 'Application Support', 'Testing'],
  },
  {
    role: 'Technical Support Representative',
    company: 'Ccubed Solutions',
    period: 'Jun 2013 — Jun 2014',
    project: 'Omnitech Support · Customer & Application Support',
    description: 'Customer-facing troubleshooting, application setup and configuration support.',
    points: [
      'Resolved software, browser, installation and configuration issues.',
      'Assisted with email client configuration and account setup.',
    ],
    tags: ['Technical Support', 'Troubleshooting'],
  },
];

const projects = [
  {
    name: 'Business Online X',
    client: 'OVERSEAS BANKING',
    category: 'Digital Banking · Microservices',
    description:
      'Backend services for a digital banking transformation platform, with event-driven communication and transaction-oriented data workflows.',
    stack: ['Node.js', 'NestJS', 'Kafka', 'MongoDB', 'PostgreSQL', 'Redis'],
    icon: Database,
    color: 'blue',
  },
  {
    name: 'Allen NEXT',
    client: 'ALLEN DIGITAL',
    category: 'EdTech · eCommerce',
    description:
      'A microservices-based backend for an online learning and course commerce platform, including payment gateway integrations.',
    stack: ['Node.js', 'Express.js', 'REST APIs', 'Razorpay', 'HDFC'],
    icon: Layers3,
    color: 'violet',
  },
  {
    name: 'Emerson',
    client: 'EMERSON ELECTRIC',
    category: 'Enterprise · Mobile Backend',
    description:
      'Enterprise backend services and integrations supporting Windows and iOS application workflows.',
    stack: ['Node.js', 'Express.js', 'Oracle', 'NGINX', 'JMeter'],
    icon: Workflow,
    color: 'orange',
  },
];

const caseStudies = [
  {
    project: 'Business Online X',
    client: 'OVERSEAS BANKING · DIGITAL BANKING',
    employer: 'SYNECHRON TECHNOLOGIES',
    intro:
      'Backend engineering for a digital banking transformation platform, focusing on secure APIs, transaction-oriented data workflows and event-driven communication.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'BACKEND & EVENT-DRIVEN SYSTEMS',
        points: [
          'Developed backend services and REST APIs using Node.js and NestJS.',
          'Worked with Apache Kafka producers and consumers for asynchronous communication.',
          'Integrated Redis for caching and AWS S3 for object storage.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'DATA MODELING & OPTIMIZATION',
        points: [
          'Worked with PostgreSQL, MongoDB and Redis.',
          'Designed MongoDB schemas and aggregation pipelines.',
          'Worked with SQL joins, indexes, transactions and query optimization.',
        ],
      },
      {
        title: 'Security',
        subtitle: 'AUTHENTICATION & AUTHORIZATION',
        points: [
          'Implemented JWT generation and verification.',
          'Worked with access tokens, refresh tokens, expiration and renewal.',
          'Implemented authentication middleware and guards.',
          'Applied RBAC, permission-based authorization, claims and scopes.',
        ],
      },
      {
        title: 'Contributions',
        subtitle: 'ENGINEERING & DELIVERY',
        points: [
          'Developed and maintained backend API capabilities.',
          'Contributed to data modeling and database query improvements.',
          'Built and maintained asynchronous Kafka integrations.',
          'Contributed to end-to-end regression automation using Playwright.',
          'Used AI-assisted tools for code generation, refactoring, testing and error analysis.',
        ],
      },
    ],
  },
  {
    project: 'Allen NEXT',
    client: 'ALLEN DIGITAL · ONLINE LEARNING & ECOMMERCE',
    employer: 'ALLEN DIGITAL',
    intro:
      'Backend engineering and team coordination for an online learning and course commerce platform, including payment integrations, cloud services and API gateway capabilities.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'MICROSERVICES & API MANAGEMENT',
        points: [
          'Designed and developed backend services using Node.js and Express.js.',
          'Worked with a microservices-based backend architecture.',
          'Configured AWS API Gateway for API routing and access control.',
          'Worked with Kong Gateway for route configuration, upstream services and rate limiting.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'PAYMENTS & AWS SERVICES',
        points: [
          'Integrated Razorpay and HDFC payment gateways for online payment flows.',
          'Used AWS EC2 for development environment deployment.',
          'Integrated AWS Lambda for serverless execution.',
          'Used Amazon SNS for notifications and Amazon SES for email delivery.',
        ],
      },
      {
        title: 'Security',
        subtitle: 'JWT & API ACCESS CONTROL',
        points: [
          'Implemented JWT generation and verification.',
          'Worked with access tokens, refresh tokens, expiration and renewal.',
          'Applied authentication middleware and authorization guards.',
          'Configured JWT-based authentication through Kong Gateway.',
          'Worked with role-based and permission-based authorization, claims and scopes.',
        ],
      },
      {
        title: 'Contributions',
        subtitle: 'ENGINEERING & TEAM DELIVERY',
        points: [
          'Led and coordinated a cross-functional engineering team.',
          'Developed REST APIs for frontend applications and internal services.',
          'Contributed to backend capabilities supporting online learning and course commerce.',
          'Integrated payment gateways and supporting cloud services.',
          'Worked on API gateway configuration and access management.',
        ],
      },
    ],
  },
  {
    project: 'Emerson',
    client: 'EMERSON ELECTRIC · ENTERPRISE MOBILE BACKEND',
    employer: 'R STAR TECHNOLOGIES',
    intro:
      'Backend services and enterprise integrations supporting Windows and iOS application workflows, with a focus on API development, Oracle integrations and secure access.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'BACKEND SERVICES & API DEVELOPMENT',
        points: [
          'Developed backend services and REST APIs using Node.js and Express.js.',
          'Supported enterprise application workflows for Windows and iOS clients.',
          'Configured NGINX as a reverse proxy for backend services.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'ORACLE ECOSYSTEM & PERFORMANCE',
        points: [
          'Worked with Oracle Database as the backend data layer.',
          'Integrated services through Oracle Mobile Hub.',
          'Worked with Oracle Integration Cloud for enterprise integrations.',
          'Used Apache JMeter for performance testing.',
        ],
      },
      {
        title: 'Security',
        subtitle: 'JWT AUTHENTICATION & AUTHORIZATION',
        points: [
          'Implemented JWT generation and verification.',
          'Worked with access tokens, refresh tokens, expiration and renewal.',
          'Applied authentication middleware and authorization guards.',
          'Worked with role-based and permission-based authorization, claims and scopes.',
        ],
      },
      {
        title: 'Contributions',
        subtitle: 'ENGINEERING & DELIVERY',
        points: [
          'Developed and maintained backend APIs using Node.js and Express.js.',
          'Integrated backend services with Oracle enterprise platforms.',
          'Worked with Oracle Database for application data requirements.',
          'Configured NGINX reverse proxy capabilities.',
          'Performed performance testing using Apache JMeter.',
        ],
      },
    ],
  },
];

const skillGroups = [
  {
    title: 'Backend engineering',
    icon: Terminal,
    skills: ['Node.js', 'NestJS', 'Express.js', 'JavaScript', 'TypeScript', 'REST API Design'],
  },
  {
    title: 'Architecture & integration',
    icon: Layers3,
    skills: ['Microservices', 'Distributed Systems', 'Event-driven Architecture', 'Apache Kafka'],
  },
  {
    title: 'Data & caching',
    icon: Database,
    skills: ['MongoDB', 'PostgreSQL', 'MySQL', 'Oracle', 'Redis'],
  },
  {
    title: 'Cloud & infrastructure',
    icon: Cloud,
    skills: ['AWS', 'EC2', 'S3', 'SNS', 'SES', 'Lambda', 'API Gateway', 'Docker', 'NGINX', 'Kong'],
  },
  {
    title: 'Security & quality',
    icon: ShieldCheck,
    skills: [
      'JWT',
      'OAuth',
      'Authentication',
      'Authorization',
      'Jest',
      'Mocha',
      'Playwright',
      'JMeter',
    ],
  },
  {
    title: 'AI-assisted engineering',
    icon: Cpu,
    skills: ['GitHub Copilot Agent', 'Claude', 'Google Gemini', 'LLM Integration'],
  },
];

const tabs = ['Overview', 'Expertise', 'Projects', 'Education', 'Experience'] as const;
type Tab = (typeof tabs)[number];

function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return localStorage.getItem('portfolio-theme') === 'light' ? 'light' : 'dark';
  });
  const [activeTab, setActiveTab] = useState<Tab>('Overview');
  const [selectedProject, setSelectedProject] = useState(0);
  const [selectedJob, setSelectedJob] = useState(0);
  const [showHeaderContact, setShowHeaderContact] = useState(false);
  const [showCaseStudy, setShowCaseStudy] = useState(false);
  const [activeCaseStudySection, setActiveCaseStudySection] = useState(0);

  const contactRef = useRef<HTMLDivElement>(null);
  const caseStudyCloseRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('portfolio-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!showCaseStudy) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    caseStudyCloseRef.current?.focus();

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowCaseStudy(false);
      }
    };

    window.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showCaseStudy]);

  const activeProject = projects[selectedProject];
  const activeJob = experience[selectedJob];
  const ProjectIcon = activeProject.icon;

  return (
    <main className="portfolio-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brand-symbol">
            M<span></span>
          </span>
          <span className="brand-name">MAZHAR HUSSAIN SHAIK</span>
        </a>

        <div className="header-right">
          <span className="header-location">
            <MapPin size={13} /> BANGALORE, INDIA
          </span>
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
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
              LET'S TALK <ArrowUpRight size={14} />
            </button>

            <AnimatePresence initial={false}>
              {showHeaderContact && (
                <motion.div
                  id="header-contact-reveal"
                  className="contact-reveal header-contact-reveal"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
          </div>{' '}
        </div>
      </header>

      <section className="dashboard" id="home">
        <aside className="profile-panel">
          <div className="profile-topline">
            <span className="eyebrow">
              <span className="status-dot" /> AVAILABLE FOR OPPORTUNITIES
            </span>
            <span className="profile-index">PROFILE / 01</span>
          </div>

          <div className="hero-copy">
            <p className="hero-pretitle">LEAD BACKEND ENGINEER</p>
            <h1>
              Engineering
              <br />
              <span>systems</span> that
              <br />
              move business.
            </h1>
            <p className="hero-description">
              I'm Mazhar — a backend engineer with <strong>9 years of experience </strong>
              building APIs, microservices and dependable digital platforms with Node.js.
            </p>
            <a
              className="text-action resume-download"
              href="/resume.pdf"
              download="Mazhar_Hussain_Shaik_Resume.pdf"
            >
              Download Resume <ArrowUpRight size={16} />
            </a>
          </div>

          <div className="profile-stats">
            <div>
              <strong>
                09<span>+</span>
              </strong>
              <small>YEARS EXPERIENCE</small>
            </div>
            <div>
              <strong>03</strong>
              <small>INDUSTRY DOMAINS</small>
            </div>
            <div>
              <strong>05</strong>
              <small>CAREER ROLES</small>
            </div>
          </div>

          <div className="profile-footer">
            <span>BACKEND ENGINEERING · SYSTEM DESIGN · DELIVERY</span>
            <div className="socials">
              <a
                href="https://github.com/mazharshaik36"
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
              >
                <Github size={17} />
              </a>
              <a
                href="https://www.linkedin.com/in/smazhar536"
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
              >
                <Linkedin size={17} />
              </a>
            </div>
          </div>
        </aside>

        <section className="content-panel">
          <nav className="tab-bar" aria-label="Portfolio sections">
            <div className="tab-list">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  className={`tab-button ${activeTab === tab ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab(tab);
                    setShowCaseStudy(false);
                  }}
                >
                  {tab}
                  {activeTab === tab && (
                    <motion.span layoutId="tab-indicator" className="tab-indicator" />
                  )}
                </button>
              ))}
            </div>
            <span className="content-counter">0{tabs.indexOf(activeTab) + 1} / 05</span>
          </nav>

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
                    I build backend systems that connect products, people and business workflows. My
                    experience spans{' '}
                    <strong>digital banking, eCommerce and enterprise platforms</strong>, with a
                    focus on clean APIs, service integration, data design and engineering quality.
                  </p>

                  <div className="overview-grid">
                    <article className="overview-card featured-card">
                      <span className="card-kicker">CORE SPECIALIZATION</span>
                      <div className="featured-icon">
                        <Code2 size={21} />
                      </div>
                      <h3>Node.js ecosystem</h3>
                      <p>
                        Building production-ready services with Node.js, NestJS, Express.js and
                        TypeScript.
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
                      <p>Microservices, asynchronous workflows and event-driven communication.</p>
                    </article>
                    <article className="overview-card">
                      <span className="card-kicker">DATA & SCALE</span>
                      <div className="small-card-icon">
                        <Database size={19} />
                      </div>
                      <h3>Data engineering</h3>
                      <p>Schema design, aggregation pipelines, query optimization and caching.</p>
                    </article>
                    <article className="overview-card">
                      <span className="card-kicker">ENGINEERING QUALITY</span>
                      <div className="small-card-icon">
                        <ShieldCheck size={19} />
                      </div>
                      <h3>Security & testing</h3>
                      <p>JWT, authorization, automated testing and reliable API delivery.</p>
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
                    <button className="text-action" onClick={() => setActiveTab('Projects')}>
                      Explore selected work <ArrowUpRight size={15} />
                    </button>
                  </div>
                </motion.div>
              )}

              {activeTab === 'Expertise' && (
                <motion.div
                  key="expertise"
                  className="tab-view"
                  initial={{ opacity: 0, y: 9 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -7 }}
                  transition={{ duration: 0.18 }}
                >
                  <div className="section-intro">
                    <div>
                      <span className="section-kicker">02 / TECHNICAL CAPABILITIES</span>
                      <h2>
                        A toolkit for
                        <br />
                        <span>real-world systems.</span>
                      </h2>
                    </div>
                    <Terminal className="intro-spark" size={27} />
                  </div>
                  <p className="panel-lead">
                    Technologies and engineering practices used to build, integrate, secure and test
                    backend platforms.
                  </p>
                  <div className="expertise-grid">
                    {skillGroups.map((group, index) => {
                      const Icon = group.icon;
                      return (
                        <article className="expertise-card" key={group.title}>
                          <div className="expertise-card-head">
                            <span className="expertise-icon">
                              <Icon size={18} />
                            </span>
                            <span className="card-number">0{index + 1}</span>
                          </div>
                          <h3>{group.title}</h3>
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
                      <span className="section-kicker">03 / SELECTED WORK</span>
                      <h2>
                        Engineering across
                        <br />
                        <span>different domains.</span>
                      </h2>
                    </div>
                    <BriefcaseBusiness className="intro-spark" size={27} />
                  </div>
                  <p className="panel-lead">
                    Selected platforms from my professional experience. Project details are
                    presented at a high level.
                  </p>

                  <div className="project-explorer">
                    <div className="project-selector">
                      {projects.map((project, index) => (
                        <button
                          key={project.name}
                          type="button"
                          className={`project-select ${selectedProject === index ? 'selected' : ''}`}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setSelectedProject(index);
                            setActiveCaseStudySection(0);
                          }}
                        >
                          {' '}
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

                      <button
                        className="text-action case-study-trigger"
                        onClick={() => {
                          setActiveCaseStudySection(0);
                          setShowCaseStudy(true);
                        }}
                      >
                        Explore case study <ArrowUpRight size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="project-disclaimer">
                    PROJECT SUMMARIES ARE HIGH-LEVEL AND EXCLUDE CONFIDENTIAL IMPLEMENTATION
                    DETAILS.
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
                      <span className="section-kicker">04 / ACADEMIC BACKGROUND</span>
                      <h2>
                        Education &<br />
                        <span>certifications.</span>
                      </h2>
                    </div>
                    <GraduationCap className="intro-spark" size={27} />
                  </div>

                  <p className="panel-lead">
                    Academic foundation and professional certification supporting my journey in
                    software engineering and enterprise development.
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
                      <span className="section-kicker">05 / CAREER JOURNEY</span>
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
                          onClick={() => setSelectedJob(index)}
                        >
                          {' '}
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

          {createPortal(
            <AnimatePresence>
              {showCaseStudy && (
                <motion.div
                  key="case-study-overlay"
                  className="case-study-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setShowCaseStudy(false)}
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
                    {/*
            CASE STUDY HEADER
          */}
                    <header className="case-study-header">
                      <div className="case-study-brand">
                        <span className="case-study-brand-icon">
                          <Layers3 size={20} />
                        </span>

                        <div>
                          <span className="card-kicker">PROJECT CASE STUDY</span>
                          <strong>{caseStudies[selectedProject].project}</strong>
                        </div>
                      </div>

                      <div className="case-study-header-right">
                        <span className="case-study-project-number">
                          PROJECT 0{selectedProject + 1} / 03
                        </span>
                        <button
                          ref={caseStudyCloseRef}
                          type="button"
                          className="case-study-close"
                          onClick={() => setShowCaseStudy(false)}
                          aria-label="Close case study"
                        >
                          <X size={21} />
                        </button>{' '}
                      </div>
                    </header>

                    {/*
            CASE STUDY HERO
          */}
                    <div className="case-study-hero">
                      <div className="case-study-hero-copy">
                        <span className="section-kicker">
                          {caseStudies[selectedProject].client}
                        </span>

                        <h1 id="case-study-title">
                          {caseStudies[selectedProject].project}
                          <span>.</span>
                        </h1>

                        <p>{caseStudies[selectedProject].intro}</p>
                        <div className="case-study-meta">
                          <span>
                            <BriefcaseBusiness size={14} />
                            {caseStudies[selectedProject].employer}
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
                          {projects[selectedProject].stack.map((item) => (
                            <span className="case-study-tech-item" key={item}>
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/*
            CASE STUDY BODY
          */}
                    <div className="case-study-workspace">
                      <aside className="case-study-sidebar">
                        <span className="card-kicker">EXPLORE PROJECT</span>

                        <div className="case-study-navigation">
                          {caseStudies[selectedProject].sections.map((section, index) => (
                            <button
                              key={section.title}
                              type="button"
                              className={
                                activeCaseStudySection === index
                                  ? 'case-study-nav-item active'
                                  : 'case-study-nav-item'
                              }
                              aria-current={activeCaseStudySection === index ? 'step' : undefined}

                              onClick={() => setActiveCaseStudySection(index)}
                            >
                              <span className="case-study-nav-number">0{index + 1}</span>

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
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={`${selectedProject}-${activeCaseStudySection}`}
                            className="case-study-detail-inner"
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2 }}
                          >
                            <div className="case-study-detail-top">
                              <span className="section-kicker">
                                SECTION 0{activeCaseStudySection + 1} / 04
                              </span>

                              <span className="case-study-detail-company">
                                {caseStudies[selectedProject].employer}
                              </span>
                            </div>

                            <h2>
                              {caseStudies[selectedProject].sections[activeCaseStudySection].title}
                              <span>.</span>
                            </h2>

                            <p className="case-study-detail-subtitle">
                              {
                                caseStudies[selectedProject].sections[activeCaseStudySection]
                                  .subtitle
                              }
                            </p>

                            <div className="case-study-points">
                              {caseStudies[selectedProject].sections[
                                activeCaseStudySection
                              ].points.map((point, index) => (
                                <article className="case-study-point" key={point}>
                                  <span className="case-study-point-number">0{index + 1}</span>

                                  <p>{point}</p>

                                  <ShieldCheck size={17} />
                                </article>
                              ))}
                            </div>

                            <div className="case-study-section-controls">
                              <button
                                type="button"
                                disabled={activeCaseStudySection === 0}
                                onClick={() => setActiveCaseStudySection((current) => current - 1)}
                              >
                                Previous section
                              </button>

                              <button
                                type="button"
                                disabled={activeCaseStudySection === 3}
                                onClick={() => setActiveCaseStudySection((current) => current + 1)}
                              >
                                Next section <ArrowUpRight size={15} />
                              </button>
                            </div>
                          </motion.div>
                        </AnimatePresence>
                      </main>
                    </div>

                    <footer className="case-study-footer">
                      <span>MAZHAR HUSSAIN SHAIK</span>
                      <span>
                        {caseStudies[selectedProject].project.toUpperCase()} · PROFESSIONAL
                        EXPERIENCE
                      </span>
                    </footer>
                  </motion.section>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}
          <footer className="content-footer">
            <span>
              DESIGNED & BUILT WITH INTENT <span className="footer-dot">·</span>{' '}
              {new Date().getFullYear()}
            </span>
            <span>MAZHAR HUSSAIN SHAIK</span>
          </footer>
        </section>
      </section>
    </main>
  );
}

export default App;
