import { sources } from '../../../shared/career';
import type { CareerMetrics, CareerCohort, Milestone } from '../../../shared/career';
import type { Metrics as AnalyticsMetrics } from '../../../shared/intelligence';
import { percent } from '../client';
export type Metrics = CareerMetrics;
export type Cohort = CareerCohort[];
export type CampaignMetrics = AnalyticsMetrics & {
  averageScore: number | null;
  resumeSessions: number;
  contactSessions: number;
  projectSessions: number;
  experienceSessions: number;
  skillsSessions: number;
  aiSessions: number;
  roleFitSessions: number;
};
type Group = CampaignMetrics & { label: string; name?: string };
export type PortfolioMetrics = {
  overall: CampaignMetrics;
  previous: CampaignMetrics | null;
  sources: Group[];
  campaigns: Group[];
  daily: Group[];
  updatedAt: number;
};
export const sourceOptions = sources.map((source): [string, string] => [source, source]);
export const optionList = (items: readonly string[]) =>
  items.map((item): [string, string] => [item, item]);
export const rate = (value: number | null, count: number, minimum = 1) =>
  value === null || count < minimum ? 'N/A' : percent(value);
export const applicationLink = (id: string) => '#applications/' + id;
export const timestamp = (at: number | string, timezone: string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(at));

export function localInput(at: number | string, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(at));
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function fromLocalInput(value: string, timezone: string) {
  const target = Date.parse(value + 'Z');
  if (!Number.isFinite(target)) throw new Error('Choose a valid date and time.');
  let utc = target;
  for (let pass = 0; pass < 4; pass++) {
    const actual = localInput(utc, timezone);
    if (actual === value) return new Date(utc).toISOString();
    utc += target - Date.parse(actual + 'Z');
  }
  throw new Error('That time does not exist in the configured timezone. Choose another time.');
}

export const milestoneFields: [Milestone, string][] = [
  ['submitted', 'Submitted'],
  ['response', 'Response received'],
  ['offer', 'Offer received'],
  ['accepted', 'Offer accepted'],
  ['rejected', 'Rejection recorded'],
  ['withdrawn', 'Withdrawal recorded'],
];
