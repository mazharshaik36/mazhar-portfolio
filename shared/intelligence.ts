import type { Activity, Point, Summary } from './analytics.ts';
import { sections, utmCampaigns, utmContents, utmMedia, utmSources } from './analytics.ts';

export const primaryMetrics = [
  'visitors',
  'pageViews',
  'sessions',
  'averageEngagementSeconds',
  'resumeClicks',
  'contactInteractions',
] as const;
export type PrimaryMetric = (typeof primaryMetrics)[number];

export const funnelStages = [
  'Portfolio visited',
  'Experience or expertise explored',
  'Project or case study explored',
  'Resume interaction',
  'Contact interaction',
] as const;

export const engagementWeights = {
  experience: ['Experience explored', 5],
  expertise: ['Expertise explored', 5],
  project: ['Project viewed', 10],
  caseStudy: ['Case study opened', 15],
  resume: ['Resume viewed', 20],
  download: ['Resume download clicked', 25],
  ai: ['AI assistant used', 10],
  roleFit: ['Role-fit analysis initiated', 15],
  contact: ['Contact interaction', 30],
} as const;
export type EngagementCategory = keyof typeof engagementWeights;

export type SessionEntry = Pick<
  Activity,
  | 'session'
  | 'city'
  | 'region'
  | 'country'
  | 'device'
  | 'browser'
  | 'source'
  | 'visitorType'
  | 'utmCampaign'
  | 'utmSource'
  | 'campaignId'
> & {
  startedAt: number | null;
  firstSeen: number;
  lastSeen: number;
  activeSeconds: number;
  interactions: number;
  score: number;
  contributions: EngagementCategory[];
  sections: Point[];
  projects: Point[];
  campaignName?: string;
};

export type Metrics = {
  visitors: number;
  sessions: number;
  pageViews: number;
  engagedSessions: number;
  averageEngagementSeconds: number;
  resumeClicks: number;
  resumeInteractions: number;
  contactInteractions: number;
  engagementRate: number;
  lastActivity: number | null;
};

export type PageOf<T> = {
  records: T[];
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  asOf: number;
};

export type IntelligenceReport = {
  counts: Summary['counts'] & { engagedSessions: number };
  previous: Partial<Record<PrimaryMetric, number>>;
  charts: Summary['charts'] & { browsers: Point[]; cases: Point[] };
  trend: {
    granularity: 'hourly' | 'daily' | 'weekly';
    points: [label: string, visitors: number, views: number][];
  };
  recent: SessionEntry[];
  funnel: number[];
  features: Point[];
  interactionTrends: { resume: [number, number]; contact: [number, number] };
  sources: [string, Metrics][];
  devices: [string, Metrics][];
  campaignMetrics: [string, Metrics][];
  updatedAt: number;
  start: number;
  end: number;
  retainedFrom: number;
};

export type CampaignInput = {
  id: string;
  name: string;
  source: (typeof utmSources)[number];
  medium: (typeof utmMedia)[number];
  identifier: (typeof utmCampaigns)[number];
  content?: (typeof utmContents)[number];
  destination?: (typeof sections)[number];
  description?: string;
};

export type Campaign = CampaignInput & {
  createdAt: number;
  updatedAt: number;
  archived: boolean;
  revision: number;
};

export type CampaignRow = Campaign & { metrics: Metrics };

export function campaignUrl(campaign: CampaignInput, origin: string) {
  const url = new URL('/', origin);
  url.searchParams.set('utm_source', campaign.source);
  url.searchParams.set('utm_medium', campaign.medium);
  url.searchParams.set('utm_campaign', campaign.identifier);
  url.searchParams.set('utm_id', campaign.id);
  if (campaign.content) url.searchParams.set('utm_content', campaign.content);
  if (campaign.destination) url.hash = campaign.destination;
  return url.toString();
}

export const insightTopics = [
  'traffic',
  'campaigns',
  'funnel',
  'sections',
  'resume',
  'contact',
  'devices',
] as const;
export type InsightTopic = (typeof insightTopics)[number];
export const insightRecommendations = [
  'referral-links',
  'project-navigation',
  'resume-placement',
  'contact-placement',
  'mobile-journey',
  'measure-campaigns',
] as const;
export type InsightRecommendation = (typeof insightRecommendations)[number];
export type Insights = {
  status: 'insufficient' | 'gemini' | 'rules';
  cached: boolean;
  generatedAt: number;
  dataUpdatedAt: number;
  start: number;
  end: number;
  sessions: number;
  minimumSessions: number;
  minimumCohort: number;
  observations: { topic: InsightTopic; text: string }[];
  recommendations: InsightRecommendation[];
};
