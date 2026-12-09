import {
  Database,
  Layers3,
  Workflow,
  Terminal,
  Cloud,
  ShieldCheck,
  Cpu,
  FlaskConical,
  Users,
} from 'lucide-react';

/* ========================================
   PROFESSIONAL EXPERIENCE
======================================== */

export type ExperienceContribution = {
  title: string;
  description: string;
};

export type ExperienceEntry = {
  role: string;
  company: string;
  period: string;
  project: string;
  description: string;
  contributions: ExperienceContribution[];
  tags: string[];
  caseStudyId?: string;
};

export const experience: ExperienceEntry[] = [
  {
    role: 'Senior Software Engineer',
    company: 'Synechron Technologies',
    period: 'Oct 2024 — May 2026',
    project: 'Business Online X · Digital Banking',
    description:
      'Backend engineering for an overseas digital banking transformation platform, focusing on microservices, secure APIs, event-driven architecture, data optimization and reliable engineering delivery.',
    contributions: [
      {
        title: 'Backend engineering',
        description:
          'Designed and developed microservices and REST APIs using Node.js, NestJS, TypeScript and Python to support digital banking workflows. Used TypeScript interfaces, types and DTOs to improve API type safety.',
      },
      {
        title: 'Event-driven architecture',
        description:
          'Built and maintained Apache Kafka producers and consumers for asynchronous event exchange between distributed backend services.',
      },
      {
        title: 'Data engineering & optimization',
        description:
          'Worked with PostgreSQL joins, indexes, transactions and query optimization. Designed MongoDB schemas and aggregation pipelines for flexible data workflows.',
      },
      {
        title: 'Caching & cloud integration',
        description:
          'Used Redis as a caching layer for frequently accessed data and worked with AWS S3 for object storage within backend application workflows.',
      },
      {
        title: 'Security engineering',
        description:
          'Implemented JWT generation and verification, access and refresh token handling, authentication middleware, authorization guards, RBAC, permission checks, claims and scopes.',
      },
      {
        title: 'Containerization & orchestration',
        description:
          'Worked with Docker and Kubernetes for containerized backend services, orchestration and deployment management.',
      },
      {
        title: 'Automated testing',
        description:
          'Created Jest unit tests and Playwright end-to-end tests for backend components and integrated application workflows.',
      },
      {
        title: 'CI/CD & engineering delivery',
        description:
          'Used Jenkins-based CI/CD pipelines for automated deployments and Git/GitHub for branching, pull requests, code reviews and merging. Collaborated with frontend engineers, QA, architects and product stakeholders through Agile sprints.',
      },
      {
        title: 'AI-assisted engineering',
        description:
          'Applied GitHub Copilot Agent, Claude and Google Gemini for code generation, refactoring, debugging, test-case support and LLM-enabled error analysis workflows.',
      },
    ],
    tags: [
      'Node.js',
      'NestJS',
      'TypeScript',
      'Python',
      'Microservices',
      'REST APIs',
      'Apache Kafka',
      'MongoDB',
      'PostgreSQL',
      'Redis',
      'AWS S3',
      'Docker',
      'Kubernetes',
      'Jenkins',
      'JWT',
      'Jest',
      'Playwright',
      'GitHub',
    ],
    caseStudyId: 'business-online-x',
  },
  {
    role: 'Senior Software Engineer',
    company: 'Allen Digital',
    period: 'Aug 2022 — Sep 2024',
    project: 'Allen NEXT · Online Learning & eCommerce',
    description:
      'Combined hands-on backend engineering with technical leadership within a 10-member cross-functional team delivering a microservices-based online learning and course commerce platform.',
    contributions: [
      {
        title: 'Technical leadership',
        description:
          'Provided technical leadership within a 10-member cross-functional team comprising three backend engineers, three frontend engineers, three QA engineers and one manager.',
      },
      {
        title: 'Backend architecture',
        description:
          'Contributed to technical architecture decisions and designed a microservices-based backend using Node.js and Express.js, including REST APIs for frontend applications and internal services.',
      },
      {
        title: 'eCommerce & order management',
        description:
          'Designed and developed backend APIs supporting online course commerce, order management and associated application workflows.',
      },
      {
        title: 'Payment integrations',
        description:
          'Integrated Razorpay and HDFC payment gateways and implemented payment service webhooks to support online payment and transaction workflows.',
      },
      {
        title: 'Asynchronous processing',
        description:
          'Integrated AWS SQS queues for message-based asynchronous processing, helping decouple backend services and application workflows.',
      },
      {
        title: 'API gateway engineering',
        description:
          'Worked with AWS API Gateway and configured Kong Gateway for API routing, upstream services, JWT authentication and rate-limiting policies.',
      },
      {
        title: 'Cloud services & orchestration',
        description:
          'Used AWS EC2 for development environments, AWS Lambda for serverless functionality, SNS for notifications and SES for email delivery. Worked with Kubernetes for container orchestration and deployment management.',
      },
      {
        title: 'Security engineering',
        description:
          'Implemented JWT-based authentication and authorization, including token lifecycle handling, middleware, guards, RBAC, permission checks, claims and scopes.',
      },
      {
        title: 'Testing & CI/CD',
        description:
          'Used Mocha for backend unit testing, GitHub Actions-based CI/CD pipelines for automated deployments and Git/GitHub for source-code management.',
      },
      {
        title: 'Team development & collaboration',
        description:
          'Coordinated backend, frontend and QA engineering activities, allocated tasks, conducted code reviews, mentored developers and participated in sprint planning.',
      },
      {
        title: 'Engineering delivery ownership',
        description:
          'Took ownership of engineering delivery activities, coordinated production deployments and supported the resolution of technical issues.',
      },
    ],
    tags: [
      'Node.js',
      'Express.js',
      'Microservices',
      'REST APIs',
      'Razorpay',
      'HDFC',
      'Webhooks',
      'AWS EC2',
      'AWS SQS',
      'AWS SNS',
      'AWS SES',
      'AWS Lambda',
      'API Gateway',
      'Kong',
      'Kubernetes',
      'GitHub Actions',
      'JWT',
      'Mocha',
      'GitHub',
    ],
    caseStudyId: 'allen-next',
  },
  {
    role: 'Software Engineer',
    company: 'R STAR Technologies',
    period: 'Jun 2021 — Aug 2022',
    project: 'Emerson Electric · Enterprise Mobile Backend',
    description:
      'Developed enterprise backend services and integrations supporting Windows and iOS applications, with a focus on API engineering, Oracle enterprise platforms, secure access and performance validation.',
    contributions: [
      {
        title: 'Backend engineering',
        description:
          'Designed, developed and maintained backend services and REST APIs using Node.js and Express.js, enabling Windows and iOS clients to communicate with enterprise backend systems.',
      },
      {
        title: 'Enterprise integration',
        description:
          'Configured and implemented Oracle Mobile Hub and developed Oracle Integration Cloud workflows to support enterprise service integrations.',
      },
      {
        title: 'Data engineering',
        description:
          'Worked with Oracle Database as the backend data layer supporting enterprise application requirements.',
      },
      {
        title: 'Security engineering',
        description:
          'Implemented JWT generation and verification, access and refresh token handling, authentication middleware, authorization guards, RBAC and permission-based authorization.',
      },
      {
        title: 'Infrastructure engineering',
        description:
          'Configured and managed NGINX as a reverse proxy to route application traffic and support backend scalability, security and performance.',
      },
      {
        title: 'Automated testing',
        description:
          'Used Jest for automated testing of backend components and application functionality.',
      },
      {
        title: 'Performance engineering',
        description:
          'Performed API performance and load testing using Apache JMeter, identified API bottlenecks and contributed to tuning service responsiveness.',
      },
    ],
    tags: [
      'Node.js',
      'Express.js',
      'REST APIs',
      'Oracle Database',
      'Oracle Mobile Hub',
      'Oracle Integration Cloud',
      'NGINX',
      'JWT',
      'Jest',
      'Apache JMeter',
    ],
    caseStudyId: 'emerson',
  },
  {
    role: 'Technical Support Engineer',
    company: 'Betsol Software India',
    period: 'Jul 2014 — Mar 2017',
    project: 'Arise Virtual Solutions · Application Support',
    description:
      'Provided end-user application support and contributed to test automation through Selenium-based workflow validation.',
    contributions: [
      {
        title: 'Technical troubleshooting',
        description:
          'Diagnosed VPN connectivity, Citrix-based application, remote-access and configuration issues.',
      },
      {
        title: 'Test automation',
        description: 'Developed Selenium automation scripts for end-to-end application workflows.',
      },
      {
        title: 'Quality assurance',
        description: 'Supported regression testing and repeatable application validation.',
      },
    ],
    tags: ['Selenium', 'Citrix', 'VPN', 'Application Support', 'Regression Testing'],
  },
  {
    role: 'Technical Support Representative',
    company: 'Ccubed Solutions',
    period: 'Jun 2013 — Jun 2014',
    project: 'Omnitech Support · Customer & Application Support',
    description:
      'Delivered customer-facing technical support for software troubleshooting, application setup and configuration.',
    contributions: [
      {
        title: 'Application troubleshooting',
        description:
          'Resolved customer issues involving software applications, web browsers, installation and configuration of third-party tools.',
      },
      {
        title: 'Customer technical support',
        description:
          'Assisted customers with email client configuration and account setup through step-by-step technical troubleshooting.',
      },
    ],
    tags: ['Technical Support', 'Troubleshooting', 'Application Configuration', 'Customer Support'],
  },
];

/* ========================================
   PROFESSIONAL PROJECTS
======================================== */

export const projects = [
  {
    id: 'business-online-x',
    name: 'Business Online X',
    client: 'OVERSEAS BANKING',
    category: 'Digital Banking · Microservices',
    description:
      'Backend engineering for a digital banking transformation platform, combining distributed microservices, secure APIs, asynchronous Kafka integrations and database optimization.',
    stack: ['Node.js', 'NestJS', 'Apache Kafka', 'PostgreSQL', 'MongoDB', 'Redis'],
    icon: Database,
    color: 'blue',
  },
  {
    id: 'allen-next',
    name: 'Allen NEXT',
    client: 'ALLEN DIGITAL',
    category: 'EdTech · eCommerce',
    description:
      'Backend engineering and technical leadership for an online learning and course commerce platform, covering microservices, order management, payment integrations and AWS services.',
    stack: ['Node.js', 'Express.js', 'AWS SQS', 'Kong', 'Razorpay', 'HDFC'],
    icon: Layers3,
    color: 'blue',
  },
  {
    id: 'emerson',
    name: 'Emerson',
    client: 'EMERSON ELECTRIC',
    category: 'Enterprise · Mobile Backend',
    description:
      'Enterprise backend engineering for Windows and iOS applications, integrating secure REST APIs, Oracle enterprise platforms, NGINX and API performance validation.',
    stack: [
      'Node.js',
      'Express.js',
      'Oracle Mobile Hub',
      'Oracle Integration Cloud',
      'NGINX',
      'JMeter',
    ],
    icon: Workflow,
    color: 'blue',
  },
];

/* ========================================
   PROFESSIONAL CASE STUDIES
======================================== */

/* ========================================
   PROJECT ENGINEERING CAPABILITY MAPS
======================================== */

export const projectCapabilities: Record<
  string,
  {
    focus: string;
    highlights: string[];
    architecture: {
      title: string;
      technologies: string;
    }[];
  }
> = {
  'business-online-x': {
    focus: 'Distributed backend engineering',
    highlights: [
      'Microservices & secure APIs',
      'Kafka-based event integration',
      'Data modeling & query optimization',
    ],
    architecture: [
      {
        title: 'Backend services',
        technologies: 'Node.js · NestJS · TypeScript · Python',
      },
      {
        title: 'Asynchronous integration',
        technologies: 'Apache Kafka',
      },
      {
        title: 'Data & caching',
        technologies: 'PostgreSQL · MongoDB · Redis',
      },
      {
        title: 'Security',
        technologies: 'JWT · RBAC · Authorization guards',
      },
      {
        title: 'Infrastructure',
        technologies: 'Docker · Kubernetes · AWS S3',
      },
      {
        title: 'Engineering quality',
        technologies: 'Jest · Playwright · Jenkins',
      },
    ],
  },

  'allen-next': {
    focus: 'Backend engineering & technical leadership',
    highlights: [
      'Technical leadership within a 10-member team',
      'Course commerce & payment integrations',
      'AWS services & asynchronous processing',
    ],
    architecture: [
      {
        title: 'Backend services',
        technologies: 'Node.js · Express.js · REST APIs',
      },
      {
        title: 'API management',
        technologies: 'AWS API Gateway · Kong · JWT',
      },
      {
        title: 'Commerce & payments',
        technologies: 'Order APIs · Razorpay · HDFC · Webhooks',
      },
      {
        title: 'Asynchronous workflows',
        technologies: 'AWS SQS · SNS · SES',
      },
      {
        title: 'Cloud infrastructure',
        technologies: 'EC2 · Lambda · Kubernetes',
      },
      {
        title: 'Engineering delivery',
        technologies: 'Mocha · GitHub Actions · Code reviews',
      },
    ],
  },

  emerson: {
    focus: 'Enterprise backend & integration engineering',
    highlights: [
      'Backend APIs for Windows & iOS',
      'Oracle enterprise integrations',
      'API performance & load testing',
    ],
    architecture: [
      {
        title: 'Application clients',
        technologies: 'Windows · iOS',
      },
      {
        title: 'Backend services',
        technologies: 'Node.js · Express.js · REST APIs',
      },
      {
        title: 'Enterprise integration',
        technologies: 'Oracle Mobile Hub · Oracle Integration Cloud',
      },
      {
        title: 'Data layer',
        technologies: 'Oracle Database',
      },
      {
        title: 'Infrastructure & security',
        technologies: 'NGINX · JWT · RBAC',
      },
      {
        title: 'Engineering quality',
        technologies: 'Jest · Apache JMeter',
      },
    ],
  },
};

export const caseStudies = [
  {
    id: 'business-online-x',
    project: 'Business Online X',
    client: 'OVERSEAS BANKING · DIGITAL BANKING',
    employer: 'SYNECHRON TECHNOLOGIES',
    intro:
      'Backend engineering for a digital banking transformation platform, focusing on microservices, secure APIs, transaction-oriented data workflows, event-driven communication and reliable engineering delivery.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'BACKEND & EVENT-DRIVEN SYSTEMS',
        points: [
          'Designed and developed microservices and REST APIs using Node.js, NestJS, TypeScript and Python.',
          'Used TypeScript interfaces, types and DTOs to define API request and response structures.',
          'Built Apache Kafka producers and consumers for asynchronous communication between distributed services.',
          'Used Redis as a caching layer and AWS S3 for object storage.',
          'Worked with Docker and Kubernetes for containerized backend services and deployment management.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'DATA MODELING & OPTIMIZATION',
        points: [
          'Worked with PostgreSQL, MongoDB and Redis.',
          'Used PostgreSQL joins, indexes and transactions for relational data operations.',
          'Contributed to database query performance optimization.',
          'Designed MongoDB schemas and aggregation pipelines for flexible data workflows.',
        ],
      },
      {
        title: 'Security',
        subtitle: 'AUTHENTICATION & AUTHORIZATION',
        points: [
          'Implemented JWT generation and verification.',
          'Worked with access tokens, refresh tokens, expiration and renewal.',
          'Implemented authentication middleware and authorization guards.',
          'Applied RBAC, permission-based authorization, claims and scopes.',
        ],
      },
      {
        title: 'Contributions',
        subtitle: 'ENGINEERING & DELIVERY',
        points: [
          'Designed, developed and maintained backend API capabilities within a microservices architecture.',
          'Contributed to data modeling and database query performance optimization.',
          'Built and maintained asynchronous Kafka integrations.',
          'Created Jest unit tests and Playwright end-to-end tests.',
          'Used Jenkins-based CI/CD pipelines to support automated deployments.',
          'Used Git/GitHub for branching, pull requests, code reviews and merging.',
          'Collaborated with frontend engineers, QA, architects and product stakeholders through Agile sprints.',
          'Applied GitHub Copilot Agent, Claude and Google Gemini for development, refactoring, debugging, testing and LLM-enabled error analysis.',
        ],
      },
    ],
  },
  {
    id: 'allen-next',
    project: 'Allen NEXT',
    client: 'ALLEN DIGITAL · ONLINE LEARNING & ECOMMERCE',
    employer: 'ALLEN DIGITAL',
    intro:
      'Backend engineering and technical leadership within a 10-member cross-functional team delivering an online learning and course commerce platform, including order management, payment integrations, asynchronous processing and secure API delivery.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'MICROSERVICES & API MANAGEMENT',
        points: [
          'Designed and developed backend services using Node.js and Express.js.',
          'Contributed to technical architecture decisions for a microservices-based backend.',
          'Worked with AWS API Gateway for API routing and access control.',
          'Configured Kong Gateway for route configuration, upstream services, JWT authentication and rate limiting.',
          'Integrated AWS SQS for asynchronous message-based processing and service decoupling.',
          'Worked with Kubernetes for container orchestration and deployment management.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'PAYMENTS & AWS SERVICES',
        points: [
          'Developed backend APIs supporting eCommerce and order management workflows.',
          'Integrated Razorpay and HDFC payment gateways for online payment flows.',
          'Implemented payment service webhooks.',
          'Used AWS EC2 for development environment deployment.',
          'Used AWS Lambda for serverless functionality.',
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
          'Provided technical leadership within a 10-member cross-functional team comprising backend engineers, frontend engineers, QA engineers and a manager.',
          'Developed REST APIs for frontend applications and internal services.',
          'Delivered backend capabilities supporting online learning, course commerce and order management.',
          'Integrated payment gateways, payment webhooks, asynchronous messaging and supporting cloud services.',
          'Used Mocha for unit testing of backend components.',
          'Used GitHub Actions-based CI/CD pipelines for automated deployments.',
          'Used Git/GitHub for branching, pull requests, code reviews and merging.',
          'Coordinated task allocation, developer mentoring, sprint planning and cross-functional engineering activities.',
          'Took ownership of engineering delivery activities, coordinated production deployments and supported technical issue resolution.',
        ],
      },
    ],
  },
  {
    id: 'emerson',
    project: 'Emerson',
    client: 'EMERSON ELECTRIC · ENTERPRISE MOBILE BACKEND',
    employer: 'R STAR TECHNOLOGIES',
    intro:
      'Backend services and enterprise integrations supporting Windows and iOS application workflows, with a focus on API engineering, Oracle integrations, secure access and performance validation.',
    sections: [
      {
        title: 'Architecture',
        subtitle: 'BACKEND SERVICES & API DEVELOPMENT',
        points: [
          'Designed and developed backend services and REST APIs using Node.js and Express.js.',
          'Supported enterprise application workflows for Windows and iOS clients.',
          'Configured and managed NGINX as a reverse proxy for backend services.',
        ],
      },
      {
        title: 'Data & Integrations',
        subtitle: 'ORACLE ECOSYSTEM & PERFORMANCE',
        points: [
          'Worked with Oracle Database as the backend data layer.',
          'Configured and implemented Oracle Mobile Hub for backend service integrations.',
          'Developed Oracle Integration Cloud workflows for enterprise integrations.',
          'Used Apache JMeter for API performance and load testing.',
        ],
      },
      {
        title: 'Security',
        subtitle: 'JWT AUTHENTICATION & AUTHORIZATION',
        points: [
          'Implemented JWT generation and verification.',
          'Worked with access tokens, refresh tokens, expiration and renewal.',
          'Applied authentication middleware and authorization guards.',
          'Worked with role-based and permission-based authorization.',
        ],
      },
      {
        title: 'Contributions',
        subtitle: 'ENGINEERING & DELIVERY',
        points: [
          'Designed, developed and maintained backend APIs using Node.js and Express.js.',
          'Configured and implemented Oracle Mobile Hub capabilities.',
          'Developed Oracle Integration Cloud workflows.',
          'Worked with Oracle Database for application data requirements.',
          'Configured and managed NGINX reverse proxy capabilities.',
          'Used Jest for automated testing of backend components.',
          'Performed API performance and load testing using Apache JMeter, identified bottlenecks and contributed to tuning service responsiveness.',
        ],
      },
    ],
  },
];

/* ========================================
   TECHNICAL EXPERTISE
======================================== */

export const skillGroups = [
  {
    title: 'Backend engineering',
    icon: Terminal,
    description: 'Building scalable APIs and production-ready backend services.',
    skills: [
      'Node.js',
      'NestJS',
      'Express.js',
      'TypeScript',
      'JavaScript',
      'Python',
      'REST API Design',
    ],
  },
  {
    title: 'Architecture & integration',
    icon: Layers3,
    description: 'Designing distributed services and event-driven integrations.',
    skills: [
      'System Design',
      'Microservices',
      'Distributed Systems',
      'Event-driven Architecture',
      'Apache Kafka',
      'AWS SQS',
    ],
  },
  {
    title: 'Data & caching',
    icon: Database,
    description: 'Data modeling, query optimization and caching strategies.',
    skills: [
      'MongoDB',
      'PostgreSQL',
      'MySQL',
      'Oracle',
      'Redis',
      'Data Modeling',
      'Query Optimization',
    ],
  },
  {
    title: 'Cloud & infrastructure',
    icon: Cloud,
    description: 'Cloud services, container orchestration, CI/CD and backend infrastructure.',
    skills: [
      'AWS',
      'EC2',
      'S3',
      'SNS',
      'SES',
      'Lambda',
      'API Gateway',
      'Docker',
      'Kubernetes',
      'NGINX',
      'Kong',
      'Jenkins',
      'GitHub Actions',
      'CI/CD',
    ],
  },
  {
    title: 'Security & API engineering',
    icon: ShieldCheck,
    description: 'Secure authentication, authorization and API access.',
    skills: ['JWT', 'OAuth', 'Authentication', 'Authorization'],
  },
  {
    title: 'Testing & reliability',
    icon: FlaskConical,
    description: 'Automated testing and performance validation.',
    skills: ['Jest', 'Mocha', 'Playwright', 'JMeter', 'Selenium', 'Automated Testing'],
  },
  {
    title: 'Technical leadership',
    icon: Users,
    description:
      'Technical ownership, developer mentoring, team collaboration and engineering delivery.',
    skills: [
      'Technical Ownership',
      'Team Leadership',
      'Cross-functional Collaboration',
      'Engineering Delivery',
      'Code Reviews',
      'Developer Mentoring',
      'Sprint Planning',
      'Agile & Scrum',
      'Git & GitHub',
    ],
  },
  {
    title: 'AI-assisted engineering',
    icon: Cpu,
    description: 'AI-enabled development workflows and LLM integration.',
    skills: ['GitHub Copilot Agent', 'Claude', 'Google Gemini', 'LLM Integration'],
  },
];

/* ========================================
   PORTFOLIO NAVIGATION
======================================== */

export const education = {
  degree: 'B.Tech',
  field: 'Computer Science and Engineering',
  institution: 'Madina Engineering College',
  completedYear: 2012,
};

export const certifications = [
  {
    name: 'MuleSoft Certified Developer',
    level: 'Level 1 · MCD',
    issuer: 'MuleSoft',
    validFrom: 'April 2021',
    validThrough: 'April 2023',
  },
];

export const tabs = ['Overview', 'Experience', 'Expertise', 'Projects', 'Education'] as const;

export type Tab = (typeof tabs)[number];
