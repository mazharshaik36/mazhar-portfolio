export const sources = [
  'LinkedIn',
  'Naukri',
  'Indeed',
  'Wellfound',
  'Instahyre',
  'Cutshort',
  'Foundit',
  'Company careers page',
  'Recruitment agency',
  'Employee referral',
  'Direct application',
  'Email',
  'Other',
] as const;
export const statuses = [
  'Saved',
  'Applied',
  'Recruiter Screening',
  'Assessment',
  'Technical Interview',
  'Hiring Manager Interview',
  'HR Interview',
  'Offer Received',
  'Accepted',
  'Rejected',
  'Withdrawn',
  'On Hold',
] as const;
export const reminderTypes = [
  'Application follow-up',
  'Interview reminder',
  'Assessment deadline',
  'Offer response deadline',
  'Recruiter follow-up',
  'Custom career reminder',
] as const;
export const workModes = ['Remote', 'Hybrid', 'Onsite'] as const;
export const employments = [
  'Full-time',
  'Part-time',
  'Contract',
  'Internship',
  'Temporary',
  'Other',
] as const;
export const careerLimits = {
  active: 300,
  archived: 500,
  assessments: 100,
  reminders: 500,
} as const;
export const defaultTimezone = 'Asia/Kolkata';
export const matchAxes = [
  'Leadership',
  'Backend architecture',
  'Node.js and TypeScript',
  'Microservices',
  'Event-driven architecture',
  'Cloud and DevOps',
  'Databases',
  'AI engineering',
  'Experience requirements',
] as const;
export type Source = (typeof sources)[number];
export type Status = (typeof statuses)[number];
export type ReminderType = (typeof reminderTypes)[number];
export type Interview = { id: string; at: string; round: string; held: boolean };
export type Milestone = 'submitted' | 'response' | 'offer' | 'accepted' | 'rejected' | 'withdrawn';
export type ApplicationSummary = {
  id: string;
  revision: number;
  company: string;
  title: string;
  category: string;
  source: Source;
  status: Status;
  createdAt: number;
  updatedAt: number;
  stageAt: number;
  archivedAt: number | null;
  milestones: Partial<Record<Milestone, string>>;
  interviews: Interview[];
  campaignId: string | null;
  assessmentId: string | null;
};
export type Application = ApplicationSummary & {
  description: string;
  posting: string;
  location: string;
  workplace: '' | (typeof workModes)[number];
  employment: '' | (typeof employments)[number];
  experience: string;
  minPay: number | null;
  maxPay: number | null;
  currency: string;
  contactName: string;
  contact: string;
  notes: string;
  history: { from: Status | null; to: Status; at: number }[];
};
export type Reminder = {
  id: string;
  revision: number;
  type: ReminderType;
  title: string;
  applicationId: string | null;
  dueAt: string;
  dateOnly: boolean;
  snoozedUntil: string | null;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
};
export type Settings = {
  revision: number;
  source: Source;
  timezone: string;
  followUpDays: number;
  enabled: boolean;
  interviews: boolean;
  quietStart: number;
  quietEnd: number;
  dailyLimit: number;
  weekly: boolean;
  campaignSummary: boolean;
  campaignMilestones: boolean;
};
export const defaultSettings: Settings = {
  revision: 0,
  source: 'LinkedIn',
  timezone: defaultTimezone,
  followUpDays: 7,
  enabled: false,
  interviews: true,
  quietStart: 22,
  quietEnd: 8,
  dailyLimit: 3,
  weekly: false,
  campaignSummary: false,
  campaignMilestones: false,
};
export type Alignment = 'Demonstrated' | 'Transferable' | 'Missing evidence' | 'Explicit gap';
export type MatchItem = { requirement: string; alignment: Alignment; evidence: string[] };
export type MatchResult = {
  method: 'Gemini with evidence validation' | 'Rule-based fallback';
  score: number | null;
  required: MatchItem[];
  preferred: MatchItem[];
  axes: MatchItem[];
  questions: string[];
  priorities: string[];
  resume: string[];
  strategy: string[];
  uncertainties: string[];
};
export type AssessmentSummary = {
  id: string;
  revision: number;
  title: string;
  score: number | null;
  method: MatchResult['method'];
  createdAt: number;
  evidenceVersion: string;
  model: string;
};
export type Assessment = AssessmentSummary & { result: MatchResult; hash: string };
export type DeliveryState =
  'Disabled' | 'Configured' | 'Pending' | 'Delivered' | 'Failed' | 'Unknown';
export type Delivery = {
  id: string;
  state: 'Pending' | 'Delivered' | 'Failed';
  attempts: number;
  at: number;
  retryAt: number;
  expiresAt: number;
  message: string;
  leaseAt?: number;
};
export type DeliveryLog = {
  revision: number;
  updatedAt: number;
  lastScheduledAt: number | null;
  lastManualAt: number | null;
  entries: Delivery[];
  attempts: number[];
  evaluatedDay?: string;
};

export function localDate(time: number, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(time);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function reminderGroup(reminder: Reminder, now: number, timezone: string) {
  if (reminder.completedAt !== null) return 'Completed';
  if (reminder.snoozedUntil && Date.parse(reminder.snoozedUntil) > now) return 'Snoozed';
  const today = localDate(now, timezone);
  const dueAt = Date.parse(reminder.snoozedUntil ?? reminder.dueAt);
  const due = localDate(dueAt, timezone);
  if (due < today || ((!reminder.dateOnly || reminder.snoozedUntil) && dueAt < now))
    return 'Overdue';
  return due === today ? 'Due today' : 'Upcoming';
}

export type CareerMetrics = {
  saved: number;
  submitted: number;
  active: number;
  responses: number;
  interviewed: number;
  offers: number;
  accepted: number;
  rejected: number;
  withdrawn: number;
  responseRate: number | null;
  interviewRate: number | null;
  interviewOfferRate: number | null;
  responseSamples: number;
  averageResponseDays: number | null;
};
export type CareerCohort = CareerMetrics & { label: string; total: number };
export type CareerOverviewData = {
  metrics: CareerMetrics;
  dueCount: number;
  due: Reminder[];
  next: (Interview & { company: string })[];
  statuses: CareerCohort[];
  sources: CareerCohort[];
  companies: CareerCohort[];
  roles: CareerCohort[];
  days: CareerCohort[];
  weeks: CareerCohort[];
  recent: ApplicationSummary[];
  timezone: string;
  updatedAt: number;
  campaignIds: string[];
};
export type CareerDeliveryStatus = {
  state: DeliveryState;
  telegramConfigured: boolean;
  scheduler: 'Recent scheduled report' | 'Unknown';
  scheduledAt: number | null;
  manualAt: number | null;
  pending: number;
  lastDelivery: { state: DeliveryState; at: number; attempts: number } | null;
};
