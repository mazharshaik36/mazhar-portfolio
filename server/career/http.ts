import { z } from 'zod';
import { defaultSettings, careerLimits, sources } from '../../shared/career.ts';
import type { Assessment, AssessmentSummary, Reminder } from '../../shared/career.ts';
import {
  groupApplications,
  applicationInput,
  applicationRows,
  applicationCsv,
  applicationMetrics,
  checkWrite,
  cohort,
  careerPeriod,
  id,
  CareerError,
  line,
  overview,
  paragraph,
  query,
  reminderInput,
  revision,
  settingsInput,
  updateApplication,
  writeApplication,
} from './application.ts';
import type { CareerStore } from './store.ts';
import { mutateCampaign } from '../analytics/campaigns.ts';
import { parseFilters } from '../analytics/input.ts';
import { paginate } from '../analytics/intelligence.ts';
import type { AnalyticsStore } from '../analytics/store.ts';
import type { ObserveConfig } from '../observability/config.ts';
import { campaignEngagement } from './engagement.ts';

const write = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('application'), id, revision, fields: applicationInput }),
  z.strictObject({ operation: z.literal('archive'), id, revision, archived: z.boolean() }),
  z.strictObject({
    operation: z.literal('delete-application'),
    id,
    revision,
    confirm: z.literal(true),
  }),
  z.strictObject({ operation: z.literal('campaign'), id, revision, campaignId: id }),
  z.strictObject({ operation: z.literal('reminder'), id, revision, fields: reminderInput }),
  z.strictObject({
    operation: z.literal('delete-reminder'),
    id,
    revision,
    confirm: z.literal(true),
  }),
  z.strictObject({
    operation: z.literal('generate'),
    description: paragraph(6000).pipe(z.string().min(40)),
    title: line(140),
    applicationId: id.nullable(),
    regenerate: z.boolean(),
  }),
  z.strictObject({
    operation: z.literal('save-assessment'),
    id,
    draftId: id,
    hash: z.string().regex(/^[a-f0-9]{64}$/),
    title: line(140),
  }),
  z.strictObject({
    operation: z.literal('link-assessment'),
    id,
    revision,
    assessmentId: id.nullable(),
  }),
  z.strictObject({
    operation: z.literal('delete-assessment'),
    id,
    revision,
    confirm: z.literal(true),
  }),
  z.strictObject({ operation: z.literal('settings'), revision, fields: settingsInput }),
  z.strictObject({ operation: z.literal('process-notifications') }),
]);

type Result = { data: unknown } | { csv: string } | { error: string; status: number };
type Options = {
  store: CareerStore;
  analytics: AnalyticsStore;
  config: ObserveConfig;
  signal: AbortSignal;
  retentionDays: number;
  provider?: boolean;
};

function pickAssessment({
  id,
  revision,
  title,
  score,
  method,
  createdAt,
  evidenceVersion,
  model,
}: Assessment): AssessmentSummary {
  return { id, revision, title, score, method, createdAt, evidenceVersion, model };
}

async function mutate(
  { store, analytics, config, signal, provider, retentionDays }: Options,
  body: unknown,
  now: number
) {
  const parsed = write.safeParse(body);
  if (!parsed.success)
    throw new CareerError(400, 'Check the required fields, dates and permitted values.');
  const input = parsed.data;
  switch (input.operation) {
    case 'application':
    case 'archive':
    case 'campaign':
    case 'delete-application': {
      const previous = await store.read('applications', input.id);
      if (
        (previous?.revision ?? 0) !== input.revision ||
        (!previous && input.operation !== 'application')
      )
        throw new CareerError(
          409,
          'This application changed or was deleted. Refresh before trying again.'
        );
      if (input.operation === 'application') {
        const settings = (await store.read('settings', 'owner')) ?? defaultSettings;
        if (
          input.fields.campaignId &&
          input.fields.campaignId !== previous?.campaignId &&
          !(await analytics.campaign(input.fields.campaignId))
        )
          throw new CareerError(409, 'This campaign is unavailable.');
        const record = updateApplication(input.fields, previous, input.id, now, settings.timezone);
        return writeApplication(store, record, input.revision);
      }
      if (!previous) throw new CareerError(404, 'Application unavailable.');
      if (input.operation === 'archive') {
        if ((previous.archivedAt !== null) === input.archived) return previous;
        return writeApplication(
          store,
          {
            ...previous,
            archivedAt: input.archived ? now : null,
            updatedAt: now,
            revision: input.revision + 1,
          },
          input.revision
        );
      }
      if (input.operation === 'campaign') {
        const existing = await analytics.campaign(input.campaignId);
        const data = {
          id: input.campaignId,
          name: 'Career campaign ' + input.campaignId.slice(0, 8),
          source: 'job-application',
          medium: 'application',
          identifier: 'career',
        } as const;
        if (existing && (existing.name !== data.name || existing.source !== data.source))
          throw new CareerError(409, 'Choose a new campaign identifier.');
        if (!existing) {
          const created = await mutateCampaign(
            analytics,
            { operation: 'save', revision: 0, data },
            now
          );
          if ('error' in created) throw new CareerError(created.status, created.error);
        }
        const record = await writeApplication(
          store,
          {
            ...previous,
            campaignId: input.campaignId,
            updatedAt: now,
            revision: input.revision + 1,
          },
          input.revision
        );
        return { record, campaign: await analytics.campaign(input.campaignId) };
      }
      if (previous.archivedAt === null)
        throw new CareerError(409, 'Archive the application before permanently deleting it.');
      checkWrite(
        await store.commit({
          checks: [
            { bucket: 'applications', id: input.id, revision: input.revision, exists: true },
          ],
          changes: [
            { bucket: 'applications', id: input.id },
            { bucket: 'summaries', id: input.id },
          ],
          removeRemindersFor: input.id,
        })
      );
      return { deleted: true };
    }
    case 'reminder': {
      const current = await store.read('reminders', input.id);
      if ((current?.revision ?? 0) !== input.revision)
        throw new CareerError(409, 'This reminder changed. Refresh before trying again.');
      const { completed, ...fields } = input.fields;
      const reminder = {
        ...fields,
        id: input.id,
        revision: input.revision + 1,
        completedAt: completed ? (current?.completedAt ?? now) : null,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      } as Reminder;
      if (
        reminder.snoozedUntil &&
        !completed &&
        Date.parse(reminder.snoozedUntil) <= now &&
        reminder.snoozedUntil !== current?.snoozedUntil
      )
        throw new CareerError(400, 'Choose a future snooze time.');
      const application = reminder.applicationId
        ? await store.read('summaries', reminder.applicationId)
        : null;
      if (
        reminder.applicationId &&
        (!application ||
          (application.archivedAt !== null &&
            (!current || current.applicationId !== application.id)))
      )
        throw new CareerError(409, 'Choose an active application or remove the application link.');
      checkWrite(
        await store.commit({
          checks: [
            { bucket: 'reminders', id: input.id, revision: input.revision },
            ...(application
              ? [
                  {
                    bucket: 'summaries' as const,
                    id: application.id,
                    revision: application.revision,
                    exists: true,
                  },
                ]
              : []),
          ],
          changes: [{ bucket: 'reminders', id: input.id, value: reminder }],
          cap: current ? undefined : { bucket: 'reminders', maximum: careerLimits.reminders },
          uniqueReminder: completed
            ? undefined
            : {
                id: input.id,
                signature: [
                  reminder.applicationId ?? '',
                  reminder.type,
                  reminder.dueAt,
                  reminder.title,
                ].join('|'),
              },
        })
      );
      return reminder;
    }
    case 'delete-reminder':
      checkWrite(
        await store.commit({
          checks: [{ bucket: 'reminders', id: input.id, revision: input.revision, exists: true }],
          changes: [{ bucket: 'reminders', id: input.id }],
        })
      );
      return { deleted: true };
    case 'settings': {
      const settings = { ...input.fields, revision: input.revision + 1 };
      checkWrite(
        await store.commit({
          settingsAt: now,
          checks: [{ bucket: 'settings', id: 'owner', revision: input.revision }],
          changes: [{ bucket: 'settings', id: 'owner', value: settings }],
        })
      );
      return settings;
    }
    case 'generate': {
      const { cleanJobDescription, createMatch, geminiMatch, matchEvidence, providerBudget } =
        await import('./match.ts');
      const application = input.applicationId
        ? await store.read('applications', input.applicationId)
        : null;
      if (input.applicationId && !application)
        throw new CareerError(404, 'Application unavailable.');
      const text = cleanJobDescription(
        input.description,
        application ? [application.notes, application.contactName, application.contact] : []
      );
      if (text.length < 40)
        throw new CareerError(
          400,
          'Paste at least 40 characters of job requirements with personal details removed.'
        );
      const useProvider = provider && config.configured.gemini;
      return {
        ...(await createMatch(
          store,
          input.title,
          text,
          input.regenerate,
          now,
          signal,
          useProvider ? geminiMatch : undefined,
          useProvider ? () => providerBudget(signal) : undefined
        )),
        evidence: matchEvidence,
      };
    }
    case 'save-assessment': {
      const draft = await store.cached(input.hash);
      if (!draft || draft.id !== input.draftId)
        throw new CareerError(
          409,
          'This assessment draft has expired or was replaced. Generate it again before saving.'
        );
      if (await store.read('assessments', input.id))
        throw new CareerError(409, 'This assessment is already saved.');
      const assessment = {
        ...draft,
        id: input.id,
        title: input.title || 'Untitled assessment',
        revision: 1,
      };
      if (Buffer.byteLength(JSON.stringify(assessment)) > 16_000)
        throw new CareerError(413, 'The assessment exceeds the storage size limit.');
      checkWrite(
        await store.commit({
          checks: [{ bucket: 'assessments', id: input.id, revision: 0 }],
          changes: [
            { bucket: 'assessments', id: input.id, value: assessment },
            { bucket: 'assessmentIndex', id: input.id, value: pickAssessment(assessment) },
          ],
          cap: { bucket: 'assessmentIndex', maximum: careerLimits.assessments },
        })
      );
      return assessment;
    }
    case 'link-assessment': {
      const previous = await store.read('applications', input.id);
      if (!previous || previous.revision !== input.revision)
        throw new CareerError(
          409,
          'This application changed. Refresh before linking an assessment.'
        );
      return writeApplication(
        store,
        {
          ...previous,
          assessmentId: input.assessmentId,
          updatedAt: now,
          revision: input.revision + 1,
        },
        input.revision
      );
    }
    case 'delete-assessment':
      checkWrite(
        await store.commit({
          checks: [{ bucket: 'assessments', id: input.id, revision: input.revision, exists: true }],
          changes: [
            { bucket: 'assessments', id: input.id },
            { bucket: 'assessmentIndex', id: input.id },
          ],
          unlinkAssessment: { id: input.id, now },
        })
      );
      return { deleted: true };
    case 'process-notifications': {
      const { processCareerNotifications } = await import('./notifications.ts');
      await processCareerNotifications(store, config, 'manual', now, signal, retentionDays);
      return { processed: true };
    }
  }
}

export async function careerRequest(
  options: Options,
  action: string,
  params: URLSearchParams,
  body: unknown,
  now: number
): Promise<Result> {
  const { store, analytics, config, retentionDays } = options;
  try {
    if (
      !(await store.allow(
        action === 'career-write' ? 'write' : 'read',
        action === 'career-write' ? 40 : 150,
        60
      ))
    )
      return { error: 'Too many career requests. Try again in a minute.', status: 429 };
    if (action === 'career-write') return { data: await mutate(options, body, now) };
    if (action === 'career-applications' || action === 'career-export') {
      const parsed = query.safeParse(Object.fromEntries(params));
      if (!parsed.success) throw new CareerError(400, 'Choose valid filters and page size.');
      const filter = parsed.data;
      const rows = applicationRows(await store.list('summaries'), filter);
      if (action === 'career-export') return { csv: applicationCsv(rows) };
      return { data: { ...paginate(rows, filter.page, filter.pageSize, now), updatedAt: now } };
    }
    if (action === 'career-context') {
      const [settings, campaigns, assessments, applications] = await Promise.all([
        store.read('settings', 'owner'),
        analytics.listCampaigns(),
        store.list('assessmentIndex'),
        params.get('applications') === '1' ? store.list('summaries') : Promise.resolve([]),
      ]);
      return {
        data: {
          timezone: settings?.timezone ?? defaultSettings.timezone,
          source: settings?.source ?? defaultSettings.source,
          followUpDays: settings?.followUpDays ?? defaultSettings.followUpDays,
          campaigns,
          assessments,
          applications: applications
            .filter((row) => row.archivedAt === null)
            .map(({ id, company, title, revision }) => ({ id, company, title, revision })),
          updatedAt: now,
        },
      };
    }
    if (action === 'career-application' || action === 'career-assessment') {
      const parsed = id.safeParse(params.get('id'));
      if (!parsed.success) throw new CareerError(400, 'Choose a valid record.');
      if (action === 'career-assessment') {
        const record = await store.read('assessments', parsed.data);
        if (!record) throw new CareerError(404, 'Assessment unavailable.');
        const { matchEvidence } = await import('./match.ts');
        return {
          data: { assessment: record, evidence: matchEvidence, updatedAt: record.createdAt },
        };
      }
      const record = await store.read('applications', parsed.data);
      if (!record) throw new CareerError(404, 'Application unavailable.');
      const [reminders, settings, campaign, assessment] = await Promise.all([
        store.list('reminders'),
        store.read('settings', 'owner'),
        record.campaignId ? analytics.campaign(record.campaignId) : null,
        record.assessmentId ? store.read('assessmentIndex', record.assessmentId) : null,
      ]);
      return {
        data: {
          record,
          reminders: reminders.filter((row) => row.applicationId === record.id),
          timezone: settings?.timezone ?? defaultSettings.timezone,
          followUpDays: settings?.followUpDays ?? defaultSettings.followUpDays,
          campaign,
          assessment,
          updatedAt: record.updatedAt,
        },
      };
    }
    if (action === 'career-assessments') {
      const records = await store.list('assessmentIndex');
      return {
        data: {
          records: records.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)),
          updatedAt: now,
        },
      };
    }
    if (action === 'career-settings') {
      const [settings, state, counts] = await Promise.all([
        store.read('settings', 'owner'),
        store.read('delivery', 'state'),
        store.counts(['summaries', 'assessmentIndex', 'reminders']),
      ]);
      const { notificationStatus } = await import('./notifications.ts');
      const preferences = settings ?? defaultSettings;
      return {
        data: {
          settings: preferences,
          status: notificationStatus(preferences, state, config, now),
          counts,
          limits: careerLimits,
          updatedAt: now,
        },
      };
    }
    if (action === 'career-followups') {
      const [all, apps, settings] = await Promise.all([
        store.list('reminders'),
        store.list('summaries'),
        store.read('settings', 'owner'),
      ]);
      const links = apps.map(({ id, company, title, archivedAt }) => ({
        id,
        company,
        title,
        archivedAt,
      }));
      const archived = new Set(links.filter((row) => row.archivedAt !== null).map((row) => row.id));
      const records = [...all].sort(
        (a, b) =>
          (a.snoozedUntil ?? a.dueAt).localeCompare(b.snoozedUntil ?? b.dueAt) ||
          a.id.localeCompare(b.id)
      );
      return {
        data: {
          records,
          links,
          paused: [...archived],
          timezone: settings?.timezone ?? defaultSettings.timezone,
          followUpDays: settings?.followUpDays ?? defaultSettings.followUpDays,
          updatedAt: now,
        },
      };
    }
    const filters = parseFilters(params, now);
    const source = z
      .enum(sources)
      .optional()
      .safeParse(params.get('careerSource') ?? undefined);
    if (!filters || !source.success)
      throw new CareerError(400, 'Choose a valid date range and application source.');
    if (action === 'career-engagement') {
      const selected = id.optional().safeParse(params.get('campaign') ?? undefined);
      if (!selected.success) throw new CareerError(400, 'Choose a valid campaign.');
      const [engagement, catalog] = await Promise.all([
        campaignEngagement(analytics, filters, retentionDays, now, selected.data),
        !selected.data ? analytics.listCampaigns() : Promise.resolve([]),
      ]);
      const names = new Map(catalog.map(({ id, name }) => [id, name]));
      return {
        data: {
          ...engagement,
          campaigns: engagement.campaigns.map((row) => ({
            ...row,
            name: names.get(row.label) ?? 'Removed campaign ' + row.label.slice(0, 8),
          })),
        },
      };
    }
    const [settings, rows] = await Promise.all([
      store.read('settings', 'owner').then((data) => data ?? defaultSettings),
      store.list('summaries'),
    ]);
    const { from, through, previousFrom, previousThrough } = careerPeriod(
      filters,
      settings.timezone
    );
    const current = cohort(rows, from, through, settings, source.data);
    if (action === 'career-overview') {
      const reminders = await store.list('reminders');
      return {
        data: {
          ...overview(current, reminders, now, settings),
          campaignIds: [
            ...new Set(current.flatMap((row) => (row.campaignId ? [row.campaignId] : []))),
          ],
        },
      };
    }
    const campaigns = await analytics.listCampaigns();
    const byCampaign = new Map(campaigns.map((row) => [row.id, row.name]));
    return {
      data: {
        current: applicationMetrics(current, settings.timezone),
        previous: applicationMetrics(
          cohort(rows, previousFrom, previousThrough, settings, source.data),
          settings.timezone
        ),
        from,
        through,
        sources: groupApplications(current, (row) => row.source, settings.timezone),
        roles: groupApplications(
          current,
          (row) => row.category || 'Uncategorized',
          settings.timezone
        ).slice(0, 20),
        campaigns: groupApplications(
          current.filter((row) => row.campaignId),
          (row) =>
            byCampaign.get(row.campaignId!) ?? 'Removed campaign ' + row.campaignId!.slice(0, 8),
          settings.timezone
        ).slice(0, 20),
        updatedAt: now,
      },
    };
  } catch (error) {
    if (error instanceof CareerError) return { error: error.message, status: error.status };
    return {
      error: 'Career Intelligence is temporarily unavailable. Try again shortly.',
      status: 503,
    };
  }
}
