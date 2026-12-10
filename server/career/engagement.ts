import { dayMs, istDate } from '../../shared/analytics.ts';
import type { Filters } from '../analytics/input.ts';
import { groupMetrics, groupSessions } from '../analytics/intelligence.ts';
import type { AnalyticsStore, IndexedActivity } from '../analytics/store.ts';

type Groups = ReturnType<typeof groupSessions>;
export const minimumSessions = 5;

function describe(groups: Groups) {
  const metrics = groupMetrics(groups);
  const count = (types: string[]) =>
    groups.filter(({ entry }) =>
      types.some((type) =>
        entry.contributions.includes(type as (typeof entry.contributions)[number])
      )
    ).length;
  const size = groups.length;
  return {
    ...metrics,
    averageScore: size ? groups.reduce((total, { entry }) => total + entry.score, 0) / size : null,
    resumeSessions: count(['resume', 'download']),
    contactSessions: count(['contact']),
    projectSessions: count(['project', 'caseStudy']),
    experienceSessions: count(['experience']),
    skillsSessions: count(['expertise']),
    aiSessions: count(['ai']),
    roleFitSessions: count(['roleFit']),
  };
}

function breakdown(groups: Groups, label: (item: Groups[number]) => string | undefined) {
  const by = new Map<string, Groups>();
  for (const row of groups) {
    const key = label(row);
    if (!key) continue;
    const values = by.get(key) ?? [];
    values.push(row);
    by.set(key, values);
  }
  return [...by]
    .map(([label, rows]) => ({ label, ...describe(rows) }))
    .sort((a, b) => b.sessions - a.sessions || a.label.localeCompare(b.label));
}

export async function campaignEngagement(
  store: AnalyticsStore,
  filter: Filters,
  retentionDays: number,
  now: number,
  id?: string
) {
  const cutoff = now - retentionDays * dayMs;
  const entries: IndexedActivity[] = [];
  // The same retained range, event ordering, session identity and engagement categories
  // as existing Reports. Only aggregate data is returned to this caller.
  for await (const row of store.read({ start: cutoff, end: filter.end, fullScan: true }))
    entries.push(row);
  const groups = groupSessions(entries, filter).filter(
    ({ entry }) => !id || entry.campaignId === id
  );
  const earlier = filter.start - (filter.end - filter.start);
  const previous =
    earlier >= cutoff
      ? groupSessions(entries, { ...filter, start: earlier, end: filter.start }).filter(
          ({ entry }) => !id || entry.campaignId === id
        )
      : null;
  return {
    overall: describe(groups),
    previous: previous ? describe(previous) : null,
    sources: id ? [] : breakdown(groups, ({ entry }) => entry.source),
    campaigns: id ? [] : breakdown(groups, ({ entry }) => entry.campaignId),
    daily: breakdown(groups, ({ entry }) => istDate(entry.firstSeen)).sort((a, b) =>
      a.label.localeCompare(b.label)
    ),
    updatedAt: now,
  };
}
