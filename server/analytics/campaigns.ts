import { z } from 'zod';
import {
  formatIst,
  sections,
  utmCampaigns,
  utmContents,
  utmMedia,
  utmSources,
} from '../../shared/analytics.ts';
import type { Campaign, CampaignRow, Metrics } from '../../shared/intelligence.ts';
import { groupMetrics } from './intelligence.ts';
import { csvCell } from './report.ts';
import type { AnalyticsStore } from './store.ts';

const id = z.uuidv4().transform((value) => value.toLowerCase());
const edit = z.strictObject({
  id,
  name: z.string().trim().min(1).max(80),
  source: z.enum(utmSources),
  medium: z.enum(utmMedia),
  identifier: z.enum(utmCampaigns),
  content: z.enum(utmContents).optional(),
  destination: z.enum(sections).optional(),
  description: z.string().trim().max(500).optional(),
});
const mutation = z.discriminatedUnion('operation', [
  z.strictObject({
    operation: z.literal('save'),
    revision: z.number().int().nonnegative(),
    data: edit,
  }),
  z.strictObject({
    operation: z.literal('archive'),
    revision: z.number().int().positive(),
    id,
    archived: z.boolean(),
  }),
  z.strictObject({ operation: z.literal('delete'), revision: z.number().int().positive(), id }),
]);
const listFilter = z.object({
  search: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'archived', 'all']).default('active'),
  channel: z.enum(utmSources).optional(),
  sort: z.enum(['created', 'sessions', 'visitors', 'name', 'activity']).default('created'),
});

export async function mutateCampaign(store: AnalyticsStore, input: unknown, now: number) {
  const parsed = mutation.safeParse(input);
  if (!parsed.success)
    return { status: 400, error: 'Check the campaign fields and approved tracking labels.' };
  const change = parsed.data;
  const id = change.operation === 'save' ? change.data.id : change.id;
  const previous = await store.campaign(id);
  if (change.revision !== (previous?.revision ?? 0) || (!previous && change.operation !== 'save'))
    return { status: 409, error: 'This campaign changed. Refresh before trying again.' };
  let record: Campaign | null = null;
  if (change.operation === 'save') {
    record = {
      ...change.data,
      id,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      archived: previous?.archived ?? false,
      revision: (previous?.revision ?? 0) + 1,
    };
  } else if (change.operation === 'archive' && previous) {
    record = {
      ...previous,
      archived: change.archived,
      updatedAt: now,
      revision: previous.revision + 1,
    };
  }
  const result = await store.writeCampaign(id, change.revision, record);
  if (result === 'capacity')
    return { status: 409, error: 'The campaign catalog holds up to 200 campaigns.' };
  if (result === 'conflict')
    return { status: 409, error: 'This campaign changed. Refresh before trying again.' };
  return { status: 200, record };
}

export function campaignRecords(
  catalog: Campaign[],
  metrics: [string, Metrics][],
  params: URLSearchParams
) {
  const parsed = listFilter.safeParse(Object.fromEntries(params));
  if (!parsed.success) return null;
  const filter = parsed.data;
  const byId = new Map(metrics);
  const query = filter.search?.toLowerCase();
  return catalog
    .filter(
      (campaign) =>
        (filter.status === 'all' || campaign.archived === (filter.status === 'archived')) &&
        (!filter.channel || campaign.source === filter.channel) &&
        (!query ||
          [campaign.name, campaign.source, campaign.identifier].some((value) =>
            value.toLowerCase().includes(query)
          ))
    )
    .map((campaign) => ({ ...campaign, metrics: byId.get(campaign.id) ?? groupMetrics([]) }))
    .sort((a, b) => {
      const difference =
        filter.sort === 'name'
          ? a.name.localeCompare(b.name)
          : filter.sort === 'sessions'
            ? b.metrics.sessions - a.metrics.sessions
            : filter.sort === 'visitors'
              ? b.metrics.visitors - a.metrics.visitors
              : filter.sort === 'activity'
                ? (b.metrics.lastActivity ?? 0) - (a.metrics.lastActivity ?? 0)
                : b.createdAt - a.createdAt;
      return difference || a.id.localeCompare(b.id);
    });
}

export function campaignsCsv(records: CampaignRow[]) {
  return [
    [
      'Campaign',
      'Source',
      'Status',
      'Visitors',
      'Sessions',
      'Page views',
      'Engaged sessions',
      'Average active seconds',
      'Resume interactions',
      'Contact interactions',
      'Engagement rate (%)',
      'Last activity IST',
      'Created IST',
    ],
    ...records.map(({ name, source, archived, metrics, createdAt }) => [
      name,
      source,
      archived ? 'Archived' : 'Active',
      metrics.visitors,
      metrics.sessions,
      metrics.pageViews,
      metrics.engagedSessions,
      metrics.averageEngagementSeconds,
      metrics.resumeInteractions,
      metrics.contactInteractions,
      metrics.engagementRate * 100,
      metrics.lastActivity ? formatIst(metrics.lastActivity) : '',
      formatIst(createdAt),
    ]),
  ]
    .map((columns) => columns.map(csvCell).join(',') + '\r\n')
    .join('');
}
