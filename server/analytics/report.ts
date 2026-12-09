import {
  dayMs,
  eventLabels,
  formatIst,
  istDate,
  istHour,
  istStart,
  projectLabels,
} from '../../shared/analytics.ts';
import type {
  Activity,
  ActivityPage,
  NumberedActivityPage,
  Point,
  Summary,
} from '../../shared/analytics.ts';
import type { Filters } from './input.ts';
import type { AnalyticsStore, IndexedActivity, IndexedPage, PageWindow } from './store.ts';

export const contact = new Set([
  'contact_clicked',
  'email_clicked',
  'linkedin_clicked',
  'github_clicked',
]);
export const interactions = new Set([
  'ai_interaction',
  'role_fit_started',
  'semantic_search_started',
]);
const aiEvents = new Set(['ai_opened', ...interactions]);
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

export function matches(event: Activity, filters: Filters) {
  const country = event.country ?? 'Unknown';
  if (
    (filters.country && country !== filters.country) ||
    (filters.device && event.device !== filters.device) ||
    (filters.source && event.source !== filters.source) ||
    (filters.type && event.type !== filters.type) ||
    (!filters.type && filters.heartbeats === 'hide' && event.type === 'engagement') ||
    (filters.visitorType && event.visitorType !== filters.visitorType)
  )
    return false;
  if (!filters.q) return true;
  const searchable = [
    eventLabels[event.type],
    event.session,
    event.visitor,
    event.section,
    event.landing,
    country,
    event.country && countryNames.of(event.country),
    event.city,
    event.region,
    event.device,
    event.browser,
    event.os,
    event.source,
    event.visitorType,
    event.referrer,
    event.utmSource,
    event.utmMedium,
    event.utmCampaign,
    event.utmContent,
    event.campaignId,
    event.project && projectLabels[event.project],
  ];
  const query = filters.q.toLowerCase();
  return searchable.some((value) => value?.toLowerCase().includes(query));
}

export async function activityPage(
  store: AnalyticsStore,
  filters: Filters,
  now: number,
  retentionDays: number,
  limit = 40
): Promise<ActivityPage> {
  const cutoff = now - retentionDays * dayMs;
  const events: Activity[] = [];
  let last: string | null = null;
  const start = filters.session ? cutoff : Math.max(cutoff, filters.start);
  const end = filters.session ? (filters.asOf ?? now) + 1 : filters.end;
  for await (const { cursor, event } of store.read({
    start,
    end,
    cursor: filters.cursor,
    session: filters.session,
  })) {
    if (!filters.session && !matches(event, filters)) continue;
    if (events.length === limit) return { events, next: last };
    last = cursor;
    events.push(event);
  }
  return { events, next: null };
}

async function filteredPage(
  store: AnalyticsStore,
  filters: Filters,
  window: PageWindow
): Promise<IndexedPage> {
  const { start, end, page, pageSize } = window;
  const requested: IndexedActivity[] = [];
  let tail: IndexedActivity[] = [];
  let totalRecords = 0;
  for await (const row of store.read({ start, end })) {
    if (!matches(row.event, filters)) continue;
    const rowPage = Math.floor(totalRecords / pageSize) + 1;
    if (rowPage === page) requested.push(row);
    else if (rowPage < page) {
      if (totalRecords % pageSize === 0) tail = [];
      tail.push(row);
    }
    totalRecords++;
  }
  const currentPage = Math.min(page, Math.max(1, Math.ceil(totalRecords / pageSize)));
  return { totalRecords, page: currentPage, rows: currentPage === page ? requested : tail };
}

export async function numberedActivityPage(
  store: AnalyticsStore,
  filters: Filters,
  now: number,
  retentionDays: number,
  page: number,
  pageSize: number
): Promise<NumberedActivityPage> {
  const window = {
    start: Math.max(now - retentionDays * dayMs, filters.start),
    end: filters.end,
    page,
    pageSize,
  };
  const unfiltered =
    !filters.country &&
    !filters.device &&
    !filters.source &&
    !filters.type &&
    !filters.visitorType &&
    !filters.q &&
    filters.heartbeats !== 'hide';
  const result =
    unfiltered && store.numberedPage
      ? await store.numberedPage(window)
      : await filteredPage(store, filters, window);
  const totalPages = Math.ceil(result.totalRecords / pageSize);
  const hasNextPage = result.page < totalPages;
  return {
    events: result.rows.map(({ event }) => event),
    next: hasNextPage ? (result.rows.at(-1)?.cursor ?? null) : null,
    asOf: filters.asOf,
    page: result.page,
    pageSize,
    totalRecords: result.totalRecords,
    totalPages,
    hasNextPage,
    hasPreviousPage: result.page > 1,
  };
}

function increment(counts: Map<string, number>, name: string, count = 1) {
  counts.set(name, (counts.get(name) ?? 0) + count);
}

function ranked(counts: Map<string, number>, limit = 12): Point[] {
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
}

export async function summarize(
  store: AnalyticsStore,
  filters: Filters,
  now: number,
  flags: Pick<Summary, 'retentionDays' | 'excluded' | 'trackingEnabled'>
): Promise<Summary> {
  const cutoff = now - flags.retentionDays * dayMs;
  const today = istStart(istDate(now));
  const start = Math.max(cutoff, filters.start);
  const periods = [today, today - dayMs, today - 6 * dayMs, today - 29 * dayMs].map(
    () => new Set<string>()
  );
  const visitors = new Set<string>();
  const returning = new Set<string>();
  const sessions = new Set<string>();
  const countries = new Set<string>();
  const byDate = new Map<string, Set<string>>();
  const pageViews = new Map<string, number>();
  const resume = new Map<string, number>();
  const hourly: Point[] = Array.from({ length: 24 }, (_, hour) => [
    String(hour).padStart(2, '0') + ':00',
    0,
  ]);
  const daily: Point[] = weekdays.map((day) => [day, 0]);
  const traffic = new Map<string, number>();
  const countryCounts = new Map<string, number>();
  const devices = new Map<string, number>();
  const sections = new Map<string, number>();
  const projects = new Map<string, number>();
  const ai = new Map<string, number>();
  let pageViewCount = 0;
  let resumeClicks = 0;
  let contactInteractions = 0;
  let aiInteractions = 0;
  let engagement = 0;

  for (let date = istStart(istDate(start)); date < filters.end; date += dayMs) {
    const label = istDate(date);
    byDate.set(label, new Set());
    pageViews.set(label, 0);
    resume.set(label, 0);
  }

  for await (const { event } of store.read({
    start: Math.min(start, Math.max(cutoff, today - 29 * dayMs)),
    end: now + 1,
  })) {
    const { timestamp, visitor, session, type } = event;
    const inRange = timestamp >= start && timestamp < filters.end;
    if (inRange) countries.add(event.country ?? 'Unknown');
    if (!matches(event, filters)) continue;
    if (timestamp >= today) periods[0].add(visitor);
    if (timestamp >= today - dayMs && timestamp < today) periods[1].add(visitor);
    if (timestamp >= today - 6 * dayMs) periods[2].add(visitor);
    if (timestamp >= today - 29 * dayMs) periods[3].add(visitor);
    if (!inRange) continue;
    const date = istDate(timestamp);
    visitors.add(visitor);
    byDate.get(date)?.add(visitor);
    if (!sessions.has(session)) {
      sessions.add(session);
      increment(traffic, event.source);
      increment(countryCounts, event.country ?? 'Unknown');
      increment(devices, event.device);
    }
    if (event.visitorType === 'Returning') returning.add(visitor);
    if (type === 'page_view') {
      pageViewCount++;
      increment(pageViews, date);
      hourly[istHour(timestamp)][1]++;
      daily[new Date(`${date}T00:00:00Z`).getUTCDay()][1]++;
    }
    if (type === 'section_viewed') increment(sections, event.section);
    if (type === 'project_viewed' && event.project)
      increment(projects, projectLabels[event.project]);
    if (type === 'resume_download_click') {
      resumeClicks++;
      increment(resume, date);
    }
    if (contact.has(type)) contactInteractions++;
    if (interactions.has(type)) aiInteractions++;
    if (aiEvents.has(type)) increment(ai, eventLabels[type]);
    if (type === 'engagement') engagement += event.seconds ?? 0;
  }

  return {
    ...flags,
    updatedAt: now,
    countries: [...countries].sort(),
    counts: {
      visitors: visitors.size,
      sessions: sessions.size,
      pageViews: pageViewCount,
      today: periods[0].size,
      yesterday: periods[1].size,
      sevenDays: periods[2].size,
      thirtyDays: periods[3].size,
      returning: returning.size,
      averageEngagementSeconds: sessions.size ? Math.round(engagement / sessions.size) : 0,
      resumeClicks,
      contactInteractions,
      aiInteractions,
    },
    charts: {
      visitors: [...byDate].map(([date, values]) => [date, values.size]),
      pageViews: [...pageViews],
      hourly,
      daily: [...daily.slice(1), daily[0]],
      traffic: ranked(traffic),
      countries: ranked(countryCounts),
      devices: ranked(devices),
      sections: ranked(sections),
      projects: ranked(projects),
      resume: [...resume],
      ai: ranked(ai),
    },
  };
}

export function csvCell(value: string | number | undefined) {
  const text = String(value ?? 'Unknown');
  const safe = /^[\p{Cc}\p{Cf}\p{Z}]*(?:[=+\-@＝＋－＠]|\t|\r|\n)/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function csv(events: Activity[], includeHeader: boolean) {
  const columns = [
    'Timestamp IST',
    'Timestamp UTC',
    'Event ID',
    'Event',
    'Visitor ID',
    'Session ID',
    'Visitor type',
    'City',
    'Region',
    'Country',
    'Device',
    'Operating system',
    'Browser',
    'Referrer',
    'Traffic source',
    'Landing section',
    'Section',
    'Project',
    'Active seconds',
    'UTM source',
    'UTM medium',
    'UTM campaign',
    'UTM content',
    'Campaign ID',
  ];
  const rows = events.map((event) => [
    formatIst(event.timestamp),
    new Date(event.timestamp).toISOString(),
    event.id,
    eventLabels[event.type],
    event.visitor,
    event.session,
    event.visitorType,
    event.city,
    event.region,
    event.country,
    event.device,
    event.os,
    event.browser,
    event.referrer,
    event.source,
    event.landing,
    event.section,
    event.project && projectLabels[event.project],
    event.seconds,
    event.utmSource,
    event.utmMedium,
    event.utmCampaign,
    event.utmContent,
    event.campaignId,
  ]);
  return [...(includeHeader ? [columns] : []), ...rows]
    .map((row) => row.map(csvCell).join(',') + '\r\n')
    .join('');
}
