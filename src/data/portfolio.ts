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

export const experience = [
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

export const projects = [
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

export const caseStudies = [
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

export const skillGroups = [
  {
    title: 'Backend engineering',
    icon: Terminal,
    description: 'Building scalable APIs and production-ready backend services.',
    skills: ['Node.js', 'NestJS', 'Express.js', 'TypeScript', 'JavaScript', 'REST API Design'],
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
    description: 'Cloud services, containerization and backend infrastructure.',
    skills: ['AWS', 'EC2', 'S3', 'SNS', 'SES', 'Lambda', 'API Gateway', 'Docker', 'NGINX', 'Kong'],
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
    skills: ['Jest', 'Mocha', 'Playwright', 'JMeter', 'Automated Testing'],
  },
  {
    title: 'Technical leadership',
    icon: Users,
    description: 'Technical ownership, team collaboration and engineering delivery.',
    skills: [
      'Technical Ownership',
      'Team Leadership',
      'Cross-functional Collaboration',
      'Engineering Delivery',
    ],
  },
  {
    title: 'AI-assisted engineering',
    icon: Cpu,
    description: 'AI-enabled development workflows and LLM integration.',
    skills: ['GitHub Copilot Agent', 'Claude', 'Google Gemini', 'LLM Integration'],
  },
];

export const tabs = ['Overview', 'Experience', 'Expertise', 'Projects', 'Education'] as const;

export type Tab = (typeof tabs)[number];
