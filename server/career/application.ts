import { z } from 'zod';
import {
  careerLimits,
  defaultTimezone,
  employments,
  localDate,
  reminderGroup,
  reminderTypes,
  sources,
  statuses,
  workModes,
} from '../../shared/career.ts';
import type {
  Application,
  ApplicationSummary,
  CareerMetrics,
  Reminder,
  Settings,
} from '../../shared/career.ts';
import type { Filters } from '../analytics/input.ts';
import { dayMs } from '../../shared/analytics.ts';
import { csvCell } from '../analytics/report.ts';
import type { CareerStore, TransactionResult } from './store.ts';

export const id = z.uuidv4().transform((value) => value.toLowerCase());
export const revision = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER - 1);
export const date = z.iso.date();
export const instant = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value).toISOString());
// Control characters are disallowed in owner-entered display text.
export const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // eslint-disable-next-line no-control-regex
    .regex(/^[^\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]*$/u);
// Preserve line breaks and tabs in multiline fields.
export const paragraph = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // eslint-disable-next-line no-control-regex
    .regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]*$/u);
const required = (max: number) => line(max).pipe(z.string().min(1));
const posting = line(600).refine((value) => {
  if (!value) return true;
  if (!/^https?:\/\//i.test(value) || value.includes('\\')) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
});
const pay = z.number().nonnegative().max(1_000_000_000).nullable();
const interview = z.strictObject({ id, at: instant, round: required(60), held: z.boolean() });
export const applicationInput = z
  .strictObject({
    company: required(100),
    title: required(140),
    category: line(60),
    source: z.enum(sources),
    status: z.enum(statuses),
    description: paragraph(6000),
    posting,
    location: line(100),
    workplace: z.union([z.literal(''), z.enum(workModes)]),
    employment: z.union([z.literal(''), z.enum(employments)]),
    experience: line(160),
    minPay: pay,
    maxPay: pay,
    currency: line(3).regex(/^(?:[A-Z]{3})?$/),
    contactName: line(100),
    contact: line(240),
    notes: paragraph(2000),
    milestones: z.strictObject({
      submitted: date.optional(),
      response: date.optional(),
      offer: date.optional(),
      accepted: date.optional(),
      rejected: date.optional(),
      withdrawn: date.optional(),
    }),
    interviews: z.array(interview).max(12),
    campaignId: id.nullable(),
    assessmentId: id.nullable(),
  })
  .refine((value) => {
    if ((value.minPay !== null || value.maxPay !== null) && !value.currency) return false;
    if (value.minPay !== null && value.maxPay !== null && value.minPay > value.maxPay) return false;
    const unique = new Set(value.interviews.map((entry) => entry.id));
    const rounds = new Set(
      value.interviews.map((entry) => entry.at + ':' + entry.round.toLowerCase())
    );
    const { submitted, ...milestones } = value.milestones;
    return (
      unique.size === value.interviews.length &&
      rounds.size === unique.size &&
      (!submitted || Object.values(milestones).every((day) => !day || day >= submitted))
    );
  });
export const reminderInput = z.strictObject({
  type: z.enum(reminderTypes),
  title: required(100),
  applicationId: id.nullable(),
  dueAt: instant,
  dateOnly: z.boolean(),
  snoozedUntil: instant.nullable(),
  completed: z.boolean(),
});
const timezone = line(60).refine((zone) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
});
export const settingsInput = z.strictObject({
  source: z.enum(sources),
  timezone,
  followUpDays: z.number().int().min(1).max(90),
  enabled: z.boolean(),
  interviews: z.boolean(),
  quietStart: z.number().int().min(0).max(23),
  quietEnd: z.number().int().min(0).max(23),
  dailyLimit: z.number().int().min(1).max(5),
  weekly: z.boolean(),
  campaignSummary: z.boolean(),
  campaignMilestones: z.boolean(),
});
export const query = z.object({
  page: z.coerce.number().int().min(1).max(800).default(1),
  pageSize: z.enum(['10', '25', '50', '100']).default('10').transform(Number),
  source: z.enum(sources).optional(),
  status: z.enum(statuses).optional(),
  search: line(100).default(''),
  archive: z.enum(['active', 'archived', 'all']).default('active'),
  sort: z.enum(['updated', 'oldest', 'company', 'submitted']).default('updated'),
});
export const isActive = (row: ApplicationSummary) =>
  row.archivedAt === null &&
  Boolean(row.milestones.submitted) &&
  !['Accepted', 'Rejected', 'Withdrawn'].includes(row.status);

export function summary(row: Application): ApplicationSummary {
  const {
    id,
    revision,
    company,
    title,
    category,
    source,
    status,
    createdAt,
    updatedAt,
    stageAt,
    archivedAt,
    milestones,
    interviews,
    campaignId,
    assessmentId,
  } = row;
  return {
    id,
    revision,
    company,
    title,
    category,
    source,
    status,
    createdAt,
    updatedAt,
    stageAt,
    archivedAt,
    milestones,
    interviews,
    campaignId,
    assessmentId,
  };
}

export function applicationRows(rows: ApplicationSummary[], input: z.output<typeof query>) {
  const search = input.search.toLowerCase();
  return rows
    .filter(
      (row) =>
        (input.archive === 'all' || (row.archivedAt !== null) === (input.archive === 'archived')) &&
        (!input.source || row.source === input.source) &&
        (!input.status || row.status === input.status) &&
        (!search ||
          [row.company, row.title, row.category].some((value) =>
            value.toLowerCase().includes(search)
          ))
    )
    .sort((a, b) => {
      const order =
        input.sort === 'company'
          ? a.company.localeCompare(b.company)
          : input.sort === 'oldest'
            ? a.createdAt - b.createdAt
            : input.sort === 'submitted'
              ? (b.milestones.submitted ?? '').localeCompare(a.milestones.submitted ?? '')
              : b.updatedAt - a.updatedAt;
      return order || a.id.localeCompare(b.id);
    });
}

export class CareerError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function checkWrite(result: TransactionResult) {
  if (result === 'ok') return;
  if (result === 'busy')
    throw new CareerError(409, 'A Career delivery has already started. Retry after it finishes.');
  if (result === 'missing')
    throw new CareerError(
      409,
      'A linked record is unavailable. Refresh and choose an existing record.'
    );
  if (result === 'capacity')
    throw new CareerError(
      409,
      'This career storage limit has been reached. Manage saved records in Settings.'
    );
  throw new CareerError(409, 'This record changed. Refresh before trying again.');
}

export async function writeApplication(store: CareerStore, record: Application, previous: number) {
  if (Buffer.byteLength(JSON.stringify(record)) > 24_000)
    throw new CareerError(
      413,
      'The application exceeds the storage size limit. Shorten its description or notes.'
    );
  checkWrite(
    await store.commit({
      checks: [
        { bucket: 'applications', id: record.id, revision: previous },
        ...(record.assessmentId
          ? [{ bucket: 'assessments' as const, id: record.assessmentId, exists: true }]
          : []),
      ],
      changes: [
        { bucket: 'applications', id: record.id, value: record },
        { bucket: 'summaries', id: record.id, value: summary(record) },
      ],
      applicationCaps: careerLimits,
    })
  );
  return record;
}

export function updateApplication(
  input: z.output<typeof applicationInput>,
  previous: Application | null,
  key: string,
  now: number,
  zone: string
): Application {
  const today = localDate(now, zone);
  if (
    Object.values(input.milestones).some((value) => value && value > today) ||
    input.interviews.some((round) => round.held && Date.parse(round.at) > now)
  )
    throw new CareerError(
      400,
      'Recorded milestones and completed interviews must be in the past or today.'
    );
  const moved = input.status !== previous?.status;
  const history = previous?.history ?? [];
  if (moved && history.length >= 80)
    throw new CareerError(409, 'This application has reached its 80-entry status history limit.');
  return {
    ...input,
    id: key,
    revision: (previous?.revision ?? 0) + 1,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    stageAt: moved ? now : (previous?.stageAt ?? now),
    archivedAt: previous?.archivedAt ?? null,
    history: moved
      ? [...history, { from: previous?.status ?? null, to: input.status, at: now }]
      : history,
  } as Application;
}

export function applicationCsv(rows: ApplicationSummary[]) {
  return [
    [
      'Company',
      'Job title',
      'Role category',
      'Source',
      'Status',
      'Submitted',
      'Response',
      'Held rounds',
      'Offer',
      'Accepted',
      'Rejected',
      'Withdrawn',
      'Archived',
    ],
    ...rows.map(
      ({ company, title, category, source, status, milestones, interviews, archivedAt }) => [
        company,
        title,
        category,
        source,
        status,
        milestones.submitted ?? '',
        milestones.response ?? '',
        interviews.filter((round) => round.held).length,
        milestones.offer ?? '',
        milestones.accepted ?? '',
        milestones.rejected ?? '',
        milestones.withdrawn ?? '',
        archivedAt !== null ? 'Yes' : 'No',
      ]
    ),
  ]
    .map((row) => row.map(csvCell).join(',') + '\r\n')
    .join('');
}

export function applicationMetrics(
  rows: ApplicationSummary[],
  zone = defaultTimezone
): CareerMetrics {
  const submitted = rows.filter((row) => row.milestones.submitted);
  const responses = submitted.filter((row) => row.milestones.response);
  const interviewed = submitted.filter((row) => row.interviews.some((round) => round.held));
  const offers = submitted.filter((row) => row.milestones.offer);
  const elapsed = responses.map(
    ({ milestones: dates }) =>
      (Date.parse(dates.response!) - Date.parse(dates.submitted!)) / 86_400_000
  );
  return {
    saved: rows.length - submitted.length,
    submitted: submitted.length,
    active: submitted.filter(isActive).length,
    responses: responses.length,
    interviewed: interviewed.length,
    offers: offers.length,
    accepted: submitted.filter((row) => row.milestones.accepted).length,
    rejected: submitted.filter((row) => row.milestones.rejected).length,
    withdrawn: submitted.filter((row) => row.milestones.withdrawn).length,
    responseRate: submitted.length ? responses.length / submitted.length : null,
    interviewRate: submitted.length ? interviewed.length / submitted.length : null,
    interviewOfferRate: interviewed.length
      ? interviewed.filter((row) => {
          const offer = row.milestones.offer;
          return (
            offer &&
            row.interviews.some(
              (round) => round.held && localDate(Date.parse(round.at), zone) <= offer
            )
          );
        }).length / interviewed.length
      : null,
    responseSamples: elapsed.length,
    averageResponseDays:
      elapsed.length >= 3 ? elapsed.reduce((sum, days) => sum + days, 0) / elapsed.length : null,
  };
}

export function groupApplications(
  rows: ApplicationSummary[],
  get: (row: ApplicationSummary) => string,
  zone = defaultTimezone
) {
  const groups = new Map<string, ApplicationSummary[]>();
  for (const row of rows) {
    const key = get(row);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups]
    .map(([label, group]) => ({ label, ...applicationMetrics(group, zone), total: group.length }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

const shiftDay = (day: string, offset: number) =>
  new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10);

export function careerPeriod(filters: Filters, zone: string) {
  const { range, asOf, from: customFrom, to: customThrough } = filters;
  const today = localDate(asOf, zone);
  const through =
    range === 'yesterday'
      ? shiftDay(today, -1)
      : range === 'custom' && customThrough && customThrough < today
        ? customThrough
        : today;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 1;
  const from =
    range === 'custom' && customFrom
      ? customFrom
      : range === '24h'
        ? localDate(asOf - dayMs, zone)
        : shiftDay(through, 1 - days);
  const length = Math.max(1, Math.round((Date.parse(through) - Date.parse(from)) / dayMs) + 1);
  return {
    from,
    through,
    previousFrom: shiftDay(from, -length),
    previousThrough: shiftDay(from, -1),
  };
}

export function cohort(
  rows: ApplicationSummary[],
  from: string,
  through: string,
  settings: Settings,
  source?: string
) {
  return rows.filter((row) => {
    const day = row.milestones.submitted ?? localDate(row.createdAt, settings.timezone);
    return day >= from && day <= through && (!source || row.source === source);
  });
}

export function overview(
  rows: ApplicationSummary[],
  reminders: Reminder[],
  now: number,
  settings: Settings
) {
  const active = new Set(rows.filter((row) => row.archivedAt === null).map((row) => row.id));
  const relevant = reminders.filter((row) => !row.applicationId || active.has(row.applicationId));
  const due = relevant.filter((row) =>
    ['Due today', 'Overdue'].includes(reminderGroup(row, now, settings.timezone))
  );
  const next = rows
    .flatMap((row) =>
      row.archivedAt !== null
        ? []
        : row.interviews
            .filter((round) => !round.held && Date.parse(round.at) >= now)
            .map((round) => ({ ...round, id: row.id, company: row.company }))
    )
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 8);
  const days = groupApplications(
    rows,
    (row) => row.milestones.submitted ?? localDate(row.createdAt, settings.timezone)
  );
  const weeks = groupApplications(rows, (row) => {
    const day = new Date(row.milestones.submitted ?? localDate(row.createdAt, settings.timezone));
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    return day.toISOString().slice(0, 10);
  });
  return {
    metrics: applicationMetrics(rows, settings.timezone),
    dueCount: due.length,
    due: due.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 8),
    next,
    statuses: groupApplications(rows, (row) => row.status),
    sources: groupApplications(rows, (row) => row.source),
    companies: groupApplications(rows, (row) => row.company).slice(0, 12),
    roles: groupApplications(rows, (row) => row.category || 'Uncategorized').slice(0, 12),
    days: days.sort((a, b) => a.label.localeCompare(b.label)),
    weeks: weeks.sort((a, b) => a.label.localeCompare(b.label)),
    recent: [...rows].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8),
    timezone: settings.timezone,
    updatedAt: now,
  };
}
