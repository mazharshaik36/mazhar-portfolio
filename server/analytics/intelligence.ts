import { createHash } from 'node:crypto';
import { dayMs, istDate, istHour, istStart, projectLabels } from '../../shared/analytics.ts';
import type { Activity, Point, Summary } from '../../shared/analytics.ts';
import { engagementWeights, funnelStages, primaryMetrics } from '../../shared/intelligence.ts';
import type {
  Campaign,
  EngagementCategory,
  IntelligenceReport,
  Metrics,
  PageOf,
  SessionEntry,
} from '../../shared/intelligence.ts';
import type { Filters } from './input.ts';
import { contact, interactions, matches, summarize } from './report.ts';
import type { AnalyticsStore, IndexedActivity } from './store.ts';

const resumeTypes = new Set(['resume_viewed', 'resume_download_click']);
const projectTypes = new Set(['project_viewed', 'case_study_opened', 'external_project_clicked']);
const aiTypes = new Set(['ai_opened', ...interactions]);
const tabFeatures = ['overview', 'experience', 'expertise', 'education', 'projects'] as const;
const featureLabels = [
  'Overview',
  'Experience',
  'Expertise',
  'Education',
  'Projects',
  'Case studies',
  'Resume',
  'Contact',
  'AI assistant',
] as const;

type SessionWork = {
  initial: Activity;
  start: number | null;
  events: Activity[];
  matches: boolean;
};

function add(counts: Map<string, number>, key: string) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function ranked(counts: Map<string, number>): Point[] {
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function categories(event: Activity): EngagementCategory[] {
  if (
    event.type === 'section_viewed' &&
    (event.section === 'experience' || event.section === 'expertise')
  )
    return [event.section];
  if (event.type === 'project_viewed') return ['project'];
  if (event.type === 'case_study_opened') return ['caseStudy'];
  if (event.type === 'resume_viewed') return ['resume'];
  if (event.type === 'resume_download_click') return ['download'];
  if (event.type === 'role_fit_started') return ['roleFit'];
  if (interactions.has(event.type)) return ['ai'];
  if (contact.has(event.type)) return ['contact'];
  return [];
}

function stageMatches(event: Activity, stage: number) {
  switch (stage) {
    case 0:
      return event.type === 'page_view';
    case 1:
      return (
        event.type === 'section_viewed' &&
        (event.section === 'experience' || event.section === 'expertise')
      );
    case 2:
      return (
        projectTypes.has(event.type) ||
        (event.type === 'section_viewed' && event.section === 'projects')
      );
    case 3:
      return resumeTypes.has(event.type);
    case 4:
      return contact.has(event.type);
    default:
      return false;
  }
}

export function sessionProgress(events: readonly Activity[]) {
  let stage = 0;
  for (const event of events) {
    if (stageMatches(event, stage)) stage++;
    if (stage === funnelStages.length) break;
  }
  return stage;
}

function sessionEntry(work: SessionWork): SessionEntry {
  const { initial, start, events } = work;
  const contributions = new Set<EngagementCategory>();
  const viewedSections = new Map<string, number>();
  const projects = new Map<string, number>();
  let activeSeconds = 0;
  let meaningful = 0;
  for (const event of events) {
    if (event.type === 'engagement') activeSeconds += event.seconds ?? 0;
    if (!['page_view', 'session_started', 'engagement'].includes(event.type)) meaningful++;
    if (event.type === 'section_viewed') add(viewedSections, event.section);
    if (event.project && projectTypes.has(event.type)) add(projects, projectLabels[event.project]);
    for (const category of categories(event)) contributions.add(category);
  }
  return {
    session: initial.session,
    startedAt: start,
    firstSeen: initial.timestamp,
    lastSeen: events.at(-1)!.timestamp,
    city: initial.city,
    region: initial.region,
    country: initial.country,
    device: initial.device,
    browser: initial.browser,
    source: initial.source,
    visitorType: initial.visitorType,
    utmCampaign: initial.utmCampaign,
    utmSource: initial.utmSource,
    campaignId: initial.campaignId,
    activeSeconds,
    interactions: meaningful,
    contributions: [...contributions],
    score: Math.min(
      100,
      [...contributions].reduce((sum, key) => sum + engagementWeights[key][1], 0)
    ),
    sections: ranked(viewedSections),
    projects: ranked(projects),
  };
}

export function groupSessions(rows: readonly IndexedActivity[], filters: Filters) {
  const grouped = new Map<string, SessionWork>();
  const seen = new Set<string>();
  for (let index = rows.length - 1; index >= 0; index--) {
    const { event } = rows[index];
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    let session = grouped.get(event.session);
    if (!session) {
      session = { initial: event, start: null, events: [], matches: false };
      grouped.set(event.session, session);
    }
    if (event.type === 'session_started' && session.start === null) session.start = event.timestamp;
    if (event.timestamp < filters.start || event.timestamp >= filters.end) continue;
    session.events.push(event);
    session.matches ||= matches(event, filters);
  }
  return [...grouped.values()]
    .filter((group) => group.matches)
    .map((work) => ({ work, entry: sessionEntry(work) }));
}

async function collect(store: AnalyticsStore, start: number, end: number) {
  const rows: IndexedActivity[] = [];
  for await (const row of store.read({ start, end, fullScan: true })) rows.push(row);
  return rows;
}

export function paginate<T>(records: T[], page: number, pageSize: number, asOf: number): PageOf<T> {
  const totalPages = Math.ceil(records.length / pageSize);
  const current = Math.max(1, Math.min(page, totalPages));
  return {
    records: records.slice((current - 1) * pageSize, current * pageSize),
    page: current,
    pageSize,
    totalRecords: records.length,
    totalPages,
    asOf,
  };
}

export function recentOrder(a: SessionEntry, b: SessionEntry) {
  return (
    (b.startedAt ?? b.firstSeen) - (a.startedAt ?? a.firstSeen) ||
    b.session.localeCompare(a.session)
  );
}

export async function sessionRecords(store: AnalyticsStore, filters: Filters, cutoff: number) {
  const rows = await collect(store, cutoff, filters.end);
  const records = groupSessions(rows, filters)
    .map(({ entry }) => entry)
    .sort(recentOrder);
  return records;
}

type Group = { work: SessionWork; entry: SessionEntry };

export function groupMetrics(groups: readonly Group[]): Metrics {
  const visitors = new Set<string>();
  let engagedSessions = 0;
  let pageViews = 0;
  let activeSeconds = 0;
  let resumeClicks = 0;
  let resumeInteractions = 0;
  let contactInteractions = 0;
  let lastActivity: number | null = null;
  for (const { entry, work } of groups) {
    visitors.add(work.initial.visitor);
    activeSeconds += entry.activeSeconds;
    if (entry.activeSeconds >= 10 || entry.score > 0) engagedSessions++;
    lastActivity = Math.max(lastActivity ?? 0, entry.lastSeen);
    for (const event of work.events) {
      if (event.type === 'page_view') pageViews++;
      if (event.type === 'resume_download_click') resumeClicks++;
      if (resumeTypes.has(event.type)) resumeInteractions++;
      if (contact.has(event.type)) contactInteractions++;
    }
  }
  return {
    visitors: visitors.size,
    sessions: groups.length,
    pageViews,
    engagedSessions,
    averageEngagementSeconds: groups.length ? Math.round(activeSeconds / groups.length) : 0,
    resumeClicks,
    resumeInteractions,
    contactInteractions,
    lastActivity,
    engagementRate: groups.length ? engagedSessions / groups.length : 0,
  };
}

function byGroup(
  groups: Group[],
  keyOf: (entry: SessionEntry) => string | undefined
): [string, Metrics][] {
  const byKey = new Map<string, Group[]>();
  for (const group of groups) {
    const key = keyOf(group.entry);
    if (!key) continue;
    const current = byKey.get(key);
    if (current) current.push(group);
    else byKey.set(key, [group]);
  }
  return [...byKey]
    .map(([key, values]): [string, Metrics] => [key, groupMetrics(values)])
    .sort((a, b) => b[1].sessions - a[1].sessions || a[0].localeCompare(b[0]));
}

function featureCounts(groups: Group[]) {
  const counts = featureLabels.map((label): Point => [label, 0]);
  for (const { work } of groups) {
    const seen = new Set<number>();
    for (const event of work.events) {
      if (event.type === 'section_viewed' || event.type === 'page_view')
        seen.add(tabFeatures.indexOf(event.section));
      if (projectTypes.has(event.type)) seen.add(4);
      if (event.type === 'case_study_opened') seen.add(5);
      if (resumeTypes.has(event.type)) seen.add(6);
      if (contact.has(event.type)) seen.add(7);
      if (aiTypes.has(event.type)) seen.add(8);
    }
    for (const index of seen) counts[index][1]++;
  }
  return counts;
}

function interactionTrends(
  groups: Group[],
  start: number,
  end: number
): IntelligenceReport['interactionTrends'] {
  const middle = Math.floor(start + (end - start) / 2);
  const counts: IntelligenceReport['interactionTrends'] = { resume: [0, 0], contact: [0, 0] };
  for (const { work } of groups) {
    const touched = { resume: [false, false], contact: [false, false] };
    for (const event of work.events) {
      const period = event.timestamp < middle ? 0 : 1;
      if (resumeTypes.has(event.type)) touched.resume[period] = true;
      if (contact.has(event.type)) touched.contact[period] = true;
    }
    for (const period of [0, 1] as const) {
      if (touched.resume[period]) counts.resume[period]++;
      if (touched.contact[period]) counts.contact[period]++;
    }
  }
  return counts;
}

function trafficTrend(
  start: number,
  end: number,
  filters: Filters,
  rows: IndexedActivity[]
): IntelligenceReport['trend'] {
  const span = end - start;
  const granularity = span <= dayMs + 1 ? 'hourly' : span > 31 * dayMs ? 'weekly' : 'daily';
  if (end <= start) return { granularity, points: [] };
  const hourMs = 3_600_000;
  const anchor = istStart(istDate(start));
  const dayOfWeek = new Date(istDate(start) + 'T00:00:00Z').getUTCDay();
  const base = granularity === 'weekly' ? anchor - ((dayOfWeek + 6) % 7) * dayMs : anchor;
  const size = granularity === 'hourly' ? hourMs : granularity === 'weekly' ? 7 * dayMs : dayMs;
  const bucket = (time: number) => base + Math.floor((time - base) / size) * size;
  const bins = new Map<number, { visitors: Set<string>; views: number }>();
  for (let time = bucket(start); time < end; time += size)
    bins.set(time, { visitors: new Set(), views: 0 });
  for (const { event } of rows) {
    if (event.timestamp < start || event.timestamp >= end || !matches(event, filters)) continue;
    const bin = bins.get(bucket(event.timestamp));
    if (!bin) continue;
    bin.visitors.add(event.visitor);
    if (event.type === 'page_view') bin.views++;
  }
  return {
    granularity,
    points: [...bins].map(([time, bin]) => [
      granularity === 'hourly'
        ? istDate(time) + ' ' + String(istHour(time)).padStart(2, '0') + ':00'
        : istDate(time),
      bin.visitors.size,
      bin.views,
    ]),
  };
}

export async function intelligenceReport(
  store: AnalyticsStore,
  filters: Filters,
  now: number,
  flags: Pick<Summary, 'retentionDays' | 'trackingEnabled' | 'excluded'>,
  campaignCatalog?: Promise<Campaign[]>
): Promise<IntelligenceReport> {
  const cutoff = now - flags.retentionDays * dayMs;
  const duration = filters.end - filters.start;
  const start = Math.max(filters.start, cutoff);
  const previousStart = filters.start - duration;
  const [rows, campaigns] = await Promise.all([
    collect(store, cutoff, filters.asOf + 1),
    campaignCatalog ?? store.listCampaigns(),
  ]);
  const local: AnalyticsStore = {
    ...store,
    async *read(window) {
      for (const row of rows)
        if (row.event.timestamp >= window.start && row.event.timestamp < window.end) yield row;
    },
  };
  const overview = await summarize(local, filters, now, flags);
  const current = groupSessions(rows, filters);
  const metrics = groupMetrics(current);
  const previous =
    previousStart >= cutoff
      ? groupMetrics(groupSessions(rows, { ...filters, start: previousStart, end: filters.start }))
      : undefined;
  const comparisons =
    previous && previous.sessions >= 5 && metrics.sessions >= 5
      ? Object.fromEntries(primaryMetrics.map((key) => [key, previous[key]]))
      : {};
  const browsers = new Map<string, number>();
  const countries = new Map<string, number>();
  const devices = new Map<string, number>();
  const traffic = new Map<string, number>();
  const cases = new Map<string, number>();
  const funnel = funnelStages.map(() => 0);
  for (const { work, entry } of current) {
    add(browsers, entry.browser ?? 'Unknown');
    add(countries, entry.country ?? 'Unknown');
    add(devices, entry.device);
    add(traffic, entry.source);
    for (const event of work.events)
      if (event.type === 'case_study_opened' && event.project)
        add(cases, projectLabels[event.project]);
    const stage = sessionProgress(work.events);
    for (let index = 0; index < stage; index++) funnel[index]++;
  }
  const recent = current
    .map(({ entry }) => entry)
    .sort(recentOrder)
    .slice(0, 5);
  const ids = new Set(campaigns.map(({ id }) => id));
  const locations = ranked(countries);
  const otherLocations = locations.slice(11).reduce((sum, [, count]) => sum + count, 0);
  return {
    counts: { ...overview.counts, engagedSessions: metrics.engagedSessions },
    previous: comparisons,
    charts: {
      ...overview.charts,
      browsers: ranked(browsers),
      cases: ranked(cases),
      traffic: ranked(traffic),
      devices: ranked(devices),
      countries:
        locations.length > 12
          ? [...locations.slice(0, 11), ['Other countries', otherLocations]]
          : locations,
    },
    trend: trafficTrend(start, filters.end, filters, rows),
    recent,
    funnel,
    features: featureCounts(current),
    interactionTrends: interactionTrends(current, start, filters.end),
    sources: byGroup(current, (entry) => entry.source),
    devices: byGroup(current, (entry) => entry.device),
    campaignMetrics: byGroup(current, (entry) =>
      entry.campaignId && ids.has(entry.campaignId) ? entry.campaignId : undefined
    ),
    updatedAt: filters.asOf,
    start,
    end: filters.end,
    retainedFrom: cutoff,
  };
}

export function normalizedReportKey(filters: Filters) {
  const { range, from, to, country, device, source, type, visitorType, q, heartbeats } = filters;
  return JSON.stringify([
    range,
    range === 'custom' && from,
    range === 'custom' && to,
    country,
    device,
    source,
    type,
    visitorType,
    q?.toLowerCase(),
    heartbeats,
  ]);
}

export async function cachedReport(
  store: AnalyticsStore,
  filters: Filters,
  now: number,
  flags: Pick<Summary, 'retentionDays' | 'trackingEnabled' | 'excluded'>,
  options: { fresh?: boolean; pinned?: boolean; campaignCatalog?: Promise<Campaign[]> } = {}
) {
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        normalizedReportKey(filters),
        istDate(now),
        flags.retentionDays,
        options.pinned ? filters.asOf : null,
      ])
    )
    .digest('hex');
  const cacheKey = 'report:v2:' + key;
  const cached = options.fresh ? null : await store.cacheRead(cacheKey);
  if (cached) return JSON.parse(cached) as IntelligenceReport;
  const report = await intelligenceReport(store, filters, now, flags, options.campaignCatalog);
  await store.cacheWrite(cacheKey, JSON.stringify(report), 30).catch(() => {});
  return report;
}
