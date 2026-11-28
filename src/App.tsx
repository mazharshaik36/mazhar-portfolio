
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight, Github, Linkedin, Mail, Phone, Moon, Sun,
  Terminal, Layers3, Database, Cloud, ShieldCheck, Cpu,
  BriefcaseBusiness, MapPin, Code2, Workflow, Sparkles,
  Server, Network, CreditCard, Smartphone, HardDrive,
  CheckCircle2
} from "lucide-react";
import "./project-case-study.css";

const experience = [
  {
    role: "Senior Software Engineer",
    company: "Synechron Technologies",
    period: "Oct 2024 — May 2026",
    project: "Business Online X · Digital Banking",
    description: "Backend engineering for an overseas banking digital transformation platform.",
    points: [
      "Developed backend services and REST APIs using Node.js and NestJS.",
      "Designed MongoDB schemas and aggregation pipelines for transaction workflows.",
      "Built Kafka producers and consumers for asynchronous communication.",
      "Contributed to end-to-end regression automation using Playwright.",
      "Applied AI-assisted tools for code generation, refactoring, testing and error analysis."
    ],
    tags: ["Node.js", "NestJS", "Kafka", "MongoDB", "Playwright"]
  },
  {
    role: "Senior Software Engineer",
    company: "Allen Digital",
    period: "Aug 2022 — Sep 2024",
    project: "Allen NEXT · Online Learning & eCommerce",
    description: "Backend development and team coordination for an online course commerce platform.",
    points: [
      "Led a cross-functional engineering team building backend capabilities.",
      "Designed a microservices-based backend using Node.js and Express.js.",
      "Developed REST APIs for frontend applications and internal services.",
      "Integrated Razorpay and HDFC payment gateways for online payment flows."
    ],
    tags: ["Node.js", "Express.js", "Microservices", "REST APIs", "Payments"]
  },
  {
    role: "Software Engineer",
    company: "R STAR Technologies",
    period: "Jun 2021 — Aug 2022",
    project: "Emerson Electric · Enterprise Mobile Backend",
    description: "Backend services and enterprise integrations supporting Windows and iOS applications.",
    points: [
      "Developed backend services and REST APIs using Node.js and Express.js.",
      "Integrated services through Oracle Mobile Hub and Oracle Integration Cloud.",
      "Worked with Oracle Database as the data layer.",
      "Configured NGINX as a reverse proxy and used Apache JMeter for performance testing."
    ],
    tags: ["Node.js", "Express.js", "Oracle", "NGINX", "JMeter"]
  },
  {
    role: "Technical Support Engineer",
    company: "Betsol Software India",
    period: "Jul 2014 — Mar 2017",
    project: "Arise Virtual Solutions · Application Support",
    description: "Application support with additional responsibility for Selenium-based automation.",
    points: [
      "Troubleshot VPN connectivity and Citrix-based application issues.",
      "Developed Selenium automation scripts for end-to-end workflows.",
      "Supported regression testing and repeatable validation."
    ],
    tags: ["Selenium", "Application Support", "Testing"]
  },
  {
    role: "Technical Support Representative",
    company: "Ccubed Solutions",
    period: "Jun 2013 — Jun 2014",
    project: "Omnitech Support · Customer & Application Support",
    description: "Customer-facing troubleshooting, application setup and configuration support.",
    points: [
      "Resolved software, browser, installation and configuration issues.",
      "Assisted with email client configuration and account setup."
    ],
    tags: ["Technical Support", "Troubleshooting"]
  }
];

const projects = [
  {
    name: "Business Online X",
    client: "SYNECHRON · OVERSEAS BANKING",
    category: "Digital Banking",
    type: "Event-driven backend engineering",
    description:
      "Backend engineering for a digital banking transformation platform, supporting transaction-oriented workflows, service communication and data-intensive operations.",
    stack: [
      "Node.js", "NestJS", "Apache Kafka", "MongoDB",
      "PostgreSQL", "Redis", "AWS S3", "Playwright"
    ],
    icon: Database,
    color: "blue",
    architecture: [
      { name: "API Consumers", detail: "Digital banking channels", icon: Smartphone },
      { name: "NestJS Services", detail: "REST API layer", icon: Server },
      { name: "Kafka", detail: "Asynchronous messaging", icon: Network },
      { name: "Data Layer", detail: "MongoDB · PostgreSQL · Redis", icon: Database },
      { name: "Object Storage", detail: "AWS S3", icon: HardDrive }
    ],
    highlights: [
      {
        title: "Backend API engineering",
        detail: "Developed REST APIs and backend capabilities using Node.js and NestJS."
      },
      {
        title: "Event-driven communication",
        detail: "Worked with Kafka producers and consumers for asynchronous service communication."
      },
      {
        title: "Data modelling",
        detail: "Designed MongoDB schemas and aggregation pipelines, and worked with PostgreSQL and Redis."
      },
      {
        title: "Quality engineering",
        detail: "Contributed to Playwright regression automation and AI-assisted engineering workflows."
      }
    ],
    ownership: [
      "Node.js and NestJS backend development",
      "MongoDB schema design and aggregation pipelines",
      "Kafka producer and consumer implementation",
      "API testing and regression automation"
    ],
    focus: ["Backend APIs", "Event-driven systems", "Data workflows", "Engineering quality"]
  },
  {
    name: "Allen NEXT",
    client: "ALLEN DIGITAL",
    category: "EdTech · eCommerce",
    type: "Microservices and payment integrations",
    description:
      "A microservices-based backend for an online learning and course commerce platform, including payment processing integrations and cloud-based service capabilities.",
    stack: [
      "Node.js", "Express.js", "Microservices", "Kong",
      "API Gateway", "AWS EC2", "AWS Lambda", "SNS", "SES",
      "Razorpay", "HDFC"
    ],
    icon: Layers3,
    color: "violet",
    architecture: [
      { name: "Web Applications", detail: "Learning and commerce channels", icon: Smartphone },
      { name: "API Gateway / Kong", detail: "Routing and access control", icon: ShieldCheck },
      { name: "Node.js Services", detail: "Express.js microservices", icon: Server },
      { name: "Payment Gateways", detail: "Razorpay · HDFC", icon: CreditCard },
      { name: "AWS Services", detail: "EC2 · Lambda · SNS · SES", icon: Cloud }
    ],
    highlights: [
      {
        title: "Microservices development",
        detail: "Designed and developed backend services using Node.js and Express.js."
      },
      {
        title: "Payment integrations",
        detail: "Integrated Razorpay and HDFC payment gateways into online payment workflows."
      },
      {
        title: "API gateway capabilities",
        detail: "Worked with Kong and API Gateway for routing, JWT-based access control and upstream service configuration."
      },
      {
        title: "AWS service integration",
        detail: "Worked with EC2, Lambda, SNS and SES for deployment and application capabilities."
      }
    ],
    ownership: [
      "Backend service design and API development",
      "Cross-functional engineering team coordination",
      "Payment gateway integrations",
      "Gateway configuration and AWS integrations"
    ],
    focus: ["Microservices", "Payment processing", "API security", "Cloud integration"]
  },
  {
    name: "Emerson",
    client: "R STAR · EMERSON ELECTRIC",
    category: "Enterprise · Mobile Backend",
    type: "Enterprise application integration",
    description:
      "Backend services and enterprise integrations supporting Windows and iOS application workflows, using Oracle platform services and an Oracle Database layer.",
    stack: [
      "Node.js", "Express.js", "Oracle Database",
      "Oracle Mobile Hub", "Oracle Integration Cloud",
      "NGINX", "Apache JMeter"
    ],
    icon: Workflow,
    color: "orange",
    architecture: [
      { name: "Client Applications", detail: "Windows · iOS", icon: Smartphone },
      { name: "NGINX", detail: "Reverse proxy", icon: Network },
      { name: "Node.js APIs", detail: "Express.js backend", icon: Server },
      { name: "Oracle Integration", detail: "Mobile Hub · Integration Cloud", icon: Workflow },
      { name: "Oracle Database", detail: "Enterprise data layer", icon: Database }
    ],
    highlights: [
      {
        title: "Backend API development",
        detail: "Developed Node.js and Express.js APIs supporting enterprise mobile application workflows."
      },
      {
        title: "Oracle platform integration",
        detail: "Integrated backend services through Oracle Mobile Hub and Oracle Integration Cloud."
      },
      {
        title: "Reverse proxy configuration",
        detail: "Configured NGINX as a reverse proxy for backend services."
      },
      {
        title: "Performance testing",
        detail: "Used Apache JMeter for performance testing and validation."
      }
    ],
    ownership: [
      "Node.js and Express.js API development",
      "Oracle platform integrations",
      "NGINX reverse proxy configuration",
      "Performance testing with Apache JMeter"
    ],
    focus: ["Enterprise APIs", "Oracle integration", "Mobile backend", "Performance testing"]
  }
];

const skillGroups = [
  {
    title: "Backend engineering",
    icon: Terminal,
    skills: ["Node.js", "NestJS", "Express.js", "JavaScript", "TypeScript", "REST API Design"]
  },
  {
    title: "Architecture & integration",
    icon: Layers3,
    skills: ["Microservices", "Distributed Systems", "Event-driven Architecture", "Apache Kafka"]
  },
  {
    title: "Data & caching",
    icon: Database,
    skills: ["MongoDB", "PostgreSQL", "MySQL", "Oracle", "Redis"]
  },
  {
    title: "Cloud & infrastructure",
    icon: Cloud,
    skills: ["AWS", "EC2", "S3", "SNS", "SES", "Lambda", "API Gateway", "Docker", "NGINX", "Kong"]
  },
  {
    title: "Security & quality",
    icon: ShieldCheck,
    skills: ["JWT", "OAuth", "Authentication", "Authorization", "Jest", "Mocha", "Playwright", "JMeter"]
  },
  {
    title: "AI-assisted engineering",
    icon: Cpu,
    skills: ["GitHub Copilot Agent", "Claude", "Google Gemini", "LLM Integration"]
  }
];

const tabs = ["Overview", "Expertise", "Projects", "Experience"] as const;
type Tab = typeof tabs[number];

function ArchitectureFlow({ items }: { items: typeof projects[number]["architecture"] }) {
  return (
    <div className="architecture-flow">
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div className="architecture-step" key={item.name}>
            <div className="architecture-node">
              <span className="architecture-node-icon"><Icon size={17} /></span>
              <span className="architecture-node-copy">
                <strong>{item.name}</strong>
                <small>{item.detail}</small>
              </span>
            </div>
            {index < items.length - 1 && (
              <span className="architecture-connector" aria-hidden="true">
                <ArrowUpRight size={14} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    return localStorage.getItem("portfolio-theme") === "light" ? "light" : "dark";
  });
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [selectedProject, setSelectedProject] = useState(0);
  const [selectedJob, setSelectedJob] = useState(0);
  const [showHeaderContact, setShowHeaderContact] = useState(false);

  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showHeaderContact) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        contactRef.current &&
        !contactRef.current.contains(event.target as Node)
      ) {
        setShowHeaderContact(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowHeaderContact(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showHeaderContact]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("portfolio-theme", theme);
  }, [theme]);

  const activeProject = projects[selectedProject];
  const activeJob = experience[selectedJob];
  const ProjectIcon = activeProject.icon;

  return (
    <main className="portfolio-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brand-symbol">M<span>.</span></span>
          <span className="brand-name">MAZHAR HUSSAIN SHAIK</span>
        </a>

        <div className="header-right">
          <span className="header-location"><MapPin size={13} /> BANGALORE, INDIA</span>

          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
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
                  transition={{ duration: 0.2 }}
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

      <section className="dashboard" id="home">
        <aside className="profile-panel">
          <div className="profile-topline">
            <span className="eyebrow"><span className="status-dot" /> AVAILABLE FOR OPPORTUNITIES</span>
            <span className="profile-index">PROFILE / 01</span>
          </div>

          <div className="hero-copy">
            <p className="hero-pretitle">LEAD BACKEND ENGINEER</p>
            <h1>
              Engineering<br />
              <span>systems</span> that<br />
              move business.
            </h1>
            <p className="hero-description">
              I'm Mazhar — a backend engineer with <strong>9 years of experience </strong>
              building APIs, microservices and dependable digital platforms with Node.js.
            </p>
          </div>

          <div className="profile-stats">
            <div><strong>09<span>+</span></strong><small>YEARS EXPERIENCE</small></div>
            <div><strong>03</strong><small>INDUSTRY DOMAINS</small></div>
            <div><strong>05</strong><small>CAREER ROLES</small></div>
          </div>

          <div className="profile-footer">
            <span>BACKEND ENGINEERING · SYSTEM DESIGN · DELIVERY</span>
            <div className="socials">
              <a href="https://github.com/mazharshaik36" target="_blank" rel="noreferrer" aria-label="GitHub"><Github size={17} /></a>
              <a href="https://www.linkedin.com/in/smazhar536" target="_blank" rel="noreferrer" aria-label="LinkedIn"><Linkedin size={17} /></a>
            </div>
          </div>
        </aside>

        <section className="content-panel">
          <nav className="tab-bar" aria-label="Portfolio sections">
            <div className="tab-list">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  className={`tab-button ${activeTab === tab ? "active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                  {activeTab === tab && <motion.span layoutId="tab-indicator" className="tab-indicator" />}
                </button>
              ))}
            </div>
            <span className="content-counter">0{tabs.indexOf(activeTab) + 1} / 04</span>
          </nav>

          <div className="panel-content">
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === "Overview" && (
                <motion.div key="overview" className="tab-view" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={{ duration: 0.18 }}>
                  <div className="section-intro">
                    <div>
                      <span className="section-kicker">01 / THE ENGINEER</span>
                      <h2>Building beyond<br /><span>the endpoint.</span></h2>
                    </div>
                    <Sparkles className="intro-spark" size={27} />
                  </div>

                  <p className="overview-copy">
                    I build backend systems that connect products, people and business workflows.
                    My experience spans <strong>digital banking, eCommerce and enterprise platforms</strong>,
                    with a focus on clean APIs, service integration, data design and engineering quality.
                  </p>

                  <div className="overview-grid">
                    <article className="overview-card featured-card">
                      <span className="card-kicker">CORE SPECIALIZATION</span>
                      <div className="featured-icon"><Code2 size={21} /></div>
                      <h3>Node.js ecosystem</h3>
                      <p>Building production-ready services with Node.js, NestJS, Express.js and TypeScript.</p>
                      <div className="mini-tags"><span>Node.js</span><span>NestJS</span><span>TypeScript</span></div>
                    </article>
                    <article className="overview-card">
                      <span className="card-kicker">ARCHITECTURE</span>
                      <div className="small-card-icon"><Workflow size={19} /></div>
                      <h3>Distributed systems</h3>
                      <p>Microservices, asynchronous workflows and event-driven communication.</p>
                    </article>
                    <article className="overview-card">
                      <span className="card-kicker">DATA & SCALE</span>
                      <div className="small-card-icon"><Database size={19} /></div>
                      <h3>Data engineering</h3>
                      <p>Schema design, aggregation pipelines, query optimization and caching.</p>
                    </article>
                    <article className="overview-card">
                      <span className="card-kicker">ENGINEERING QUALITY</span>
                      <div className="small-card-icon"><ShieldCheck size={19} /></div>
                      <h3>Security & testing</h3>
                      <p>JWT, authorization, automated testing and reliable API delivery.</p>
                    </article>
                  </div>

                  <div className="overview-bottom">
                    <div>
                      <span className="card-kicker">INDUSTRIES</span>
                      <div className="industry-list"><span>Digital Banking</span><span>EdTech & eCommerce</span><span>Enterprise</span></div>
                    </div>
                    <button className="text-action" onClick={() => setActiveTab("Projects")}>
                      Explore selected work <ArrowUpRight size={15} />
                    </button>
                  </div>
                </motion.div>
              )}

              {activeTab === "Expertise" && (
                <motion.div key="expertise" className="tab-view" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={{ duration: 0.18 }}>
                  <div className="section-intro">
                    <div>
                      <span className="section-kicker">02 / TECHNICAL CAPABILITIES</span>
                      <h2>A toolkit for<br /><span>real-world systems.</span></h2>
                    </div>
                    <Terminal className="intro-spark" size={27} />
                  </div>
                  <p className="panel-lead">Technologies and engineering practices used to build, integrate, secure and test backend platforms.</p>
                  <div className="expertise-grid">
                    {skillGroups.map((group, index) => {
                      const Icon = group.icon;
                      return (
                        <article className="expertise-card" key={group.title}>
                          <div className="expertise-card-head">
                            <span className="expertise-icon"><Icon size={18} /></span>
                            <span className="card-number">0{index + 1}</span>
                          </div>
                          <h3>{group.title}</h3>
                          <div className="skill-pills">{group.skills.map(skill => <span key={skill}>{skill}</span>)}</div>
                        </article>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {activeTab === "Projects" && (
                <motion.div key="projects" className="tab-view project-case-studies" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={{ duration: 0.18 }}>
                  <div className="section-intro">
                    <div>
                      <span className="section-kicker">03 / SELECTED WORK</span>
                      <h2>Engineering across<br /><span>different domains.</span></h2>
                    </div>
                    <BriefcaseBusiness className="intro-spark" size={27} />
                  </div>

                  <p className="panel-lead">
                    A closer look at the platforms, backend capabilities and technologies
                    I've worked with throughout my engineering career.
                  </p>

                  <div className="project-explorer">
                    <div className="project-selector">
                      {projects.map((project, index) => (
                        <button
                          key={project.name}
                          className={`project-select ${selectedProject === index ? "selected" : ""}`}
                          onClick={() => setSelectedProject(index)}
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
                        <span className="project-live-mark"><span /> PROFESSIONAL PROJECT</span>
                      </div>
                      <div className="project-large-icon"><ProjectIcon size={29} /></div>
                      <span className="project-category">{activeProject.category}</span>
                      <h3>{activeProject.name}</h3>
                      <p>{activeProject.description}</p>
                      <div className="project-stack">
                        {activeProject.stack.map(item => <span key={item}>{item}</span>)}
                      </div>
                    </div>
                  </div>

                  <section className="case-study-section">
                    <div className="case-study-heading">
                      <div>
                        <span className="case-study-kicker">SYSTEM OVERVIEW</span>
                        <h3>Technology landscape</h3>
                      </div>
                      <span className="illustrative-label">ILLUSTRATIVE VIEW</span>
                    </div>
                    <p className="case-study-intro">
                      A simplified view of the key application layers and technologies
                      associated with this project. It is not a production architecture diagram.
                    </p>
                    <ArchitectureFlow items={activeProject.architecture} />
                  </section>

                  <section className="case-study-section">
                    <div className="case-study-heading">
                      <div>
                        <span className="case-study-kicker">ENGINEERING CONTRIBUTIONS</span>
                        <h3>Technical highlights</h3>
                      </div>
                      <span className="case-study-count">0{activeProject.highlights.length} AREAS</span>
                    </div>

                    <div className="highlight-grid">
                      {activeProject.highlights.map((item, index) => (
                        <article className="highlight-card" key={item.title}>
                          <span className="highlight-index">0{index + 1}</span>
                          <h4>{item.title}</h4>
                          <p>{item.detail}</p>
                        </article>
                      ))}
                    </div>
                  </section>

                  <section className="case-study-section ownership-section">
                    <div className="case-study-heading">
                      <div>
                        <span className="case-study-kicker">MY CONTRIBUTION</span>
                        <h3>Areas of ownership</h3>
                      </div>
                      <CheckCircle2 size={20} />
                    </div>

                    <div className="ownership-list">
                      {activeProject.ownership.map(item => (
                        <div className="ownership-item" key={item}>
                          <CheckCircle2 size={15} />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="case-study-section">
                    <div className="case-study-heading">
                      <div>
                        <span className="case-study-kicker">ENGINEERING FOCUS</span>
                        <h3>Core capabilities applied</h3>
                      </div>
                    </div>
                    <div className="focus-tags">
                      {activeProject.focus.map(item => <span key={item}>{item}</span>)}
                    </div>
                  </section>

                  <div className="project-disclaimer">
                    PROJECT SUMMARIES ARE HIGH-LEVEL AND EXCLUDE CONFIDENTIAL IMPLEMENTATION DETAILS.
                  </div>
                </motion.div>
              )}

              {activeTab === "Experience" && (
                <motion.div key="experience" className="tab-view" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -7 }} transition={{ duration: 0.18 }}>
                  <div className="section-intro">
                    <div>
                      <span className="section-kicker">04 / CAREER JOURNEY</span>
                      <h2>Experience that<br /><span>keeps compounding.</span></h2>
                    </div>
                    <BriefcaseBusiness className="intro-spark" size={27} />
                  </div>
                  <p className="panel-lead">A progression through backend engineering, enterprise integrations, application support and test automation.</p>

                  <div className="experience-explorer">
                    <div className="experience-list">
                      {experience.map((job, index) => (
                        <button
                          key={job.company}
                          className={`experience-select ${selectedJob === index ? "selected" : ""}`}
                          onClick={() => setSelectedJob(index)}
                        >
                          <span className="experience-number">0{index + 1}</span>
                          <span>{job.company}<small>{job.period}</small></span>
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
                      <ul>{activeJob.points.map(point => <li key={point}>{point}</li>)}</ul>
                      <div className="project-stack">{activeJob.tags.map(tag => <span key={tag}>{tag}</span>)}</div>
                    </article>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <footer className="content-footer">
            <span>DESIGNED & BUILT WITH INTENT <span className="footer-dot">·</span> {new Date().getFullYear()}</span>
            <span>MAZHAR HUSSAIN SHAIK</span>
          </footer>
        </section>
      </section>
    </main>
  );
}

export default App;
