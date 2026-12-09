import { z } from 'zod';
import {
  dayMs,
  deviceTypes,
  eventLabels,
  istRange,
  maxBatch,
  presets,
  projectLabels,
  referrers,
  sections,
  trafficSources,
  utmCampaigns,
  utmContents,
  utmMedia,
  utmSources,
  visitorTypes,
} from '../../shared/analytics.ts';
import type { Activity, EventType } from '../../shared/analytics.ts';

const eventTypes = Object.keys(eventLabels) as EventType[];
const projects = Object.keys(projectLabels) as (keyof typeof projectLabels)[];
const domains = Object.keys(referrers) as (keyof typeof referrers)[];
const uid = z.uuidv4().transform((id) => id.toLowerCase());
const country = z.string().regex(/^(?:[A-Z]{2}|Unknown)$/);
const event = z
  .strictObject({
    id: uid,
    type: z.enum(eventTypes),
    section: z.enum(sections),
    project: z.enum(projects).optional(),
    seconds: z.number().int().min(1).max(75).optional(),
  })
  .refine(
    ({ type, project, seconds }) =>
      (type === 'engagement') === (seconds !== undefined) &&
      (type === 'project_viewed' ||
        type === 'case_study_opened' ||
        type === 'external_project_clicked') === Boolean(project)
  );

export const batchSchema = z.strictObject({
  visitor: uid,
  session: uid,
  landing: z.enum(sections),
  referrer: z.enum(domains).optional(),
  referring: z.enum(['direct', 'internal', 'external']),
  utmSource: z.enum(utmSources).optional(),
  utmMedium: z.enum(utmMedia).optional(),
  utmCampaign: z.enum(utmCampaigns).optional(),
  utmContent: z.enum(utmContents).optional(),
  campaignId: uid.optional(),
  events: z.array(event).min(1).max(maxBatch),
});

export type Batch = z.infer<typeof batchSchema>;

export function trafficSource(batch: Batch): Activity['source'] {
  if (batch.utmSource || batch.utmMedium || batch.utmCampaign || batch.campaignId)
    return 'Campaign';
  if (batch.referrer) return referrers[batch.referrer];
  if (batch.referring === 'external') return 'Referral';
  return batch.referring === 'direct' ? 'Direct' : 'Unknown';
}

export function isRobot(request: Request) {
  const agent = request.headers.get('user-agent') ?? '';
  return (
    !agent ||
    /bot\b|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|preview|curl|wget|googleother|facebookexternalhit/i.test(
      agent
    ) ||
    /prefetch|prerender/i.test(
      `${request.headers.get('sec-purpose') ?? ''} ${request.headers.get('purpose') ?? ''}`
    )
  );
}

export function describeAgent(agent: string): Pick<Activity, 'device' | 'os' | 'browser'> {
  const tablet = /iPad|Tablet|Android(?!.*Mobile)|Macintosh.*Mobile/i.test(agent);
  const device = tablet
    ? 'Tablet'
    : /Mobile|iPhone|iPod/i.test(agent)
      ? 'Mobile'
      : /Windows NT|Macintosh|X11|CrOS/i.test(agent)
        ? 'Desktop'
        : 'Unknown';
  const os = /iPad|iPhone|iPod|Macintosh.*Mobile/i.test(agent)
    ? 'iOS/iPadOS'
    : /Android/i.test(agent)
      ? 'Android'
      : /CrOS/i.test(agent)
        ? 'ChromeOS'
        : /Windows NT/i.test(agent)
          ? 'Windows'
          : /Macintosh/i.test(agent)
            ? 'macOS'
            : /Linux/i.test(agent)
              ? 'Linux'
              : undefined;
  const browser = /Edg[AiOS]*\//i.test(agent)
    ? 'Edge'
    : /OPR\/|Opera\//i.test(agent)
      ? 'Opera'
      : /SamsungBrowser\//i.test(agent)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//i.test(agent)
          ? 'Firefox'
          : /Chrome\/|CriOS\//i.test(agent)
            ? 'Chrome'
            : /Version\/.*Safari\//i.test(agent)
              ? 'Safari'
              : undefined;
  return { device, os, browser };
}

function locationText(raw: string | null) {
  if (!raw || raw.length > 360) return;
  try {
    const value = decodeURIComponent(raw).trim();
    if (value.length <= 80 && /^[\p{L}\p{M}\p{N} .’'()-]+$/u.test(value)) return value;
  } catch {
    return undefined;
  }
}

export function visitorCountry(request: Request, trusted: boolean) {
  const code = trusted ? request.headers.get('x-vercel-ip-country') : null;
  return code && /^[A-Z]{2}$/.test(code) ? code : undefined;
}

export function geolocation(request: Request, trusted: boolean) {
  if (!trusted) return {};
  return {
    country: visitorCountry(request, trusted),
    city: locationText(request.headers.get('x-vercel-ip-city')),
    region: locationText(request.headers.get('x-vercel-ip-country-region')),
  };
}

const cursorFormat = /^\d{13}:\d{2}:[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const filterSchema = z.object({
  range: z.enum(presets).default('7d'),
  from: z.string().length(10).optional(),
  to: z.string().length(10).optional(),
  country: country.optional(),
  device: z.enum(deviceTypes).optional(),
  source: z.enum(trafficSources).optional(),
  type: z.enum(eventTypes).optional(),
  visitorType: z.enum(visitorTypes).optional(),
  q: z.string().trim().max(80).optional(),
  cursor: z.string().regex(cursorFormat).optional(),
  session: uid.optional(),
  heartbeats: z.enum(['include', 'hide']).optional(),
});

export function parsePagination(params: URLSearchParams, defaultSize: number, maxSize: number) {
  const page = params.get('page') ?? '1';
  const size = params.get('pageSize') ?? String(defaultSize);
  if (!/^[1-9]\d{0,8}$/.test(page) || !/^[1-9]\d{0,8}$/.test(size)) return;
  return { page: Number(page), pageSize: Math.min(Number(size), maxSize) };
}

export function parseFilters(params: URLSearchParams, now: number) {
  const result = filterSchema.safeParse(Object.fromEntries(params));
  if (!result.success) return;
  const filters = result.data;
  const [start, end] = istRange(now, filters.range, filters.from, filters.to);
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    end - start > 90 * dayMs ||
    start < Date.UTC(2000, 0, 1) ||
    end > now + 2 * dayMs
  )
    return;
  return { ...filters, asOf: now, start, end: Math.min(now + 1, end) };
}

export type Filters = NonNullable<ReturnType<typeof parseFilters>>;

export async function readBody(request: Request, limit: number) {
  const length = Number(request.headers.get('content-length'));
  if (length > limit) return;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  if (!reader) return text;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
