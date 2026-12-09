export const analyticsPath = '/admin/analytics';
export const analyticsApi = '/api/analytics';
export const analyticsFavicon = '/analytics-favicon.svg';
export const analyticsTitle = 'Portfolio Intelligence | Mazhar Hussain Shaik';
export const consentCookie = 'portfolio_analytics_consent';
export const ownerCookie = 'portfolio_analytics_excluded';
export type TrackingPolicy = 'default-on' | 'consent-required' | 'disabled' | 'excluded';

export function trackingAllowed(policy: TrackingPolicy | undefined, preference: string) {
  return (
    (policy === 'default-on' || policy === 'consent-required') &&
    (preference === 'yes' || (preference === '' && policy === 'default-on'))
  );
}
export const maxBatch = 12;
export const dayMs = 86_400_000;
export const sessionIdleMs = 30 * 60_000;

export const eventLabels = {
  page_view: 'Page view',
  session_started: 'Session started',
  section_viewed: 'Section viewed',
  resume_viewed: 'Resume viewed',
  resume_download_click: 'Resume download click',
  contact_clicked: 'Contact opened',
  email_clicked: 'Email click',
  linkedin_clicked: 'LinkedIn click',
  github_clicked: 'GitHub click',
  project_viewed: 'Project viewed',
  case_study_opened: 'Case study opened',
  external_project_clicked: 'External project click',
  ai_opened: 'AI assistant opened',
  ai_interaction: 'AI assistant interaction',
  role_fit_started: 'Role-fit analysis initiated',
  semantic_search_started: 'Semantic search initiated',
  engagement: 'Engagement update',
} as const;
export type EventType = keyof typeof eventLabels;

export const sections = ['overview', 'projects', 'experience', 'expertise', 'education'] as const;
export const projectLabels = {
  'business-online-x': 'Business Online X',
  'allen-next': 'Allen NEXT',
  emerson: 'Emerson',
} as const;
export type Project = keyof typeof projectLabels;
export const deviceTypes = ['Desktop', 'Mobile', 'Tablet', 'Unknown'] as const;
export const trafficSources = [
  'Direct',
  'Search',
  'Social',
  'Referral',
  'Campaign',
  'Unknown',
] as const;
export const visitorTypes = ['First-time', 'Returning'] as const;

// Only known campaign labels and referring platforms are accepted. URLs and arbitrary
// campaign strings may contain private information.
export const utmSources = [
  'linkedin',
  'github',
  'google',
  'bing',
  'newsletter',
  'email',
  'resume',
  'portfolio',
  'reddit',
  'x',
  'facebook',
  'direct',
  'naukri',
  'indeed',
  'foundit',
  'wellfound',
  'instahyre',
  'cutshort',
  'job-application',
  'recruitment-agency',
  'custom',
] as const;
export const utmMedia = [
  'social',
  'organic',
  'referral',
  'email',
  'cpc',
  'paid-social',
  'qr',
  'link',
  'profile',
  'application',
  'message',
] as const;
export const utmCampaigns = ['portfolio', 'resume', 'recruiting', 'job-search', 'career'] as const;
export const utmContents = [
  'profile',
  'resume',
  'application',
  'message',
  'signature',
  'post',
] as const;
export const referrers = {
  'google.com': 'Search',
  'bing.com': 'Search',
  'duckduckgo.com': 'Search',
  'yahoo.com': 'Search',
  'ecosia.org': 'Search',
  'linkedin.com': 'Social',
  'github.com': 'Referral',
  'reddit.com': 'Social',
  'x.com': 'Social',
  't.co': 'Social',
  'twitter.com': 'Social',
  'facebook.com': 'Social',
  'instagram.com': 'Social',
  'youtube.com': 'Social',
  'chatgpt.com': 'Referral',
  'perplexity.ai': 'Referral',
} as const;

export type CapturedEvent = {
  id: string;
  type: EventType;
  section: (typeof sections)[number];
  project?: Project;
  seconds?: number;
};

export type Activity = CapturedEvent & {
  timestamp: number;
  visitor: string;
  session: string;
  visitorType: (typeof visitorTypes)[number];
  landing: (typeof sections)[number];
  country?: string;
  city?: string;
  region?: string;
  device: (typeof deviceTypes)[number];
  browser?: string;
  os?: string;
  source: (typeof trafficSources)[number];
  referrer?: keyof typeof referrers;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  campaignId?: string;
};

export const activityPageSizes = [10, 25, 50, 100] as const;
export const defaultActivityPageSize = activityPageSizes[0];
export const maxActivityPageSize = activityPageSizes[activityPageSizes.length - 1];

export type ActivityPage = { events: Activity[]; next: string | null };
export type NumberedActivityPage = ActivityPage & {
  asOf: number;
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};
export type Point = [label: string, count: number];
export type Summary = {
  counts: {
    visitors: number;
    sessions: number;
    pageViews: number;
    today: number;
    yesterday: number;
    sevenDays: number;
    thirtyDays: number;
    returning: number;
    averageEngagementSeconds: number;
    resumeClicks: number;
    contactInteractions: number;
    aiInteractions: number;
  };
  charts: Record<
    | 'visitors'
    | 'pageViews'
    | 'hourly'
    | 'daily'
    | 'traffic'
    | 'countries'
    | 'devices'
    | 'sections'
    | 'projects'
    | 'resume'
    | 'ai',
    Point[]
  >;
  countries: string[];
  updatedAt: number;
  trackingEnabled: boolean;
  excluded: boolean;
  retentionDays: number;
};

// Asia/Kolkata has a fixed UTC+05:30 offset for the modern dates supported here.
const offset = 330 * 60_000;
const istFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

export function formatIst(timestamp: number) {
  const parts = Object.fromEntries(
    istFormat.formatToParts(timestamp).map(({ type, value }) => [type, value])
  );
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute}:${parts.second} ${parts.dayPeriod.toUpperCase()} IST`;
}

export function istDate(timestamp: number) {
  return new Date(timestamp + offset).toISOString().slice(0, 10);
}

export function istHour(timestamp: number) {
  return new Date(timestamp + offset).getUTCHours();
}

export function istStart(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(midnight) && new Date(midnight).toISOString().slice(0, 10) === date
    ? midnight - offset
    : NaN;
}

export const presets = ['today', 'yesterday', '24h', '7d', '30d', '90d', 'custom'] as const;
export type Preset = (typeof presets)[number];

export function istRange(
  now: number,
  preset: Preset,
  from?: string,
  to?: string
): [number, number] {
  const today = istStart(istDate(now));
  switch (preset) {
    case 'today':
      return [today, today + dayMs];
    case 'yesterday':
      return [today - dayMs, today];
    case '24h':
      return [now - dayMs, now + 1];
    case '7d':
      return [today - 6 * dayMs, today + dayMs];
    case '30d':
      return [today - 29 * dayMs, today + dayMs];
    case '90d':
      return [today - 89 * dayMs, today + dayMs];
    case 'custom':
      return [istStart(from ?? ''), istStart(to ?? '') + dayMs];
  }
}
