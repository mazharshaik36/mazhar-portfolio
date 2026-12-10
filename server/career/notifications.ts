import { createHash } from 'node:crypto';
import { dayMs } from '../../shared/analytics.ts';
import { defaultSettings, localDate } from '../../shared/career.ts';
import type {
  CareerDeliveryStatus,
  Delivery,
  DeliveryLog,
  Reminder,
  Settings,
} from '../../shared/career.ts';
import type { ObserveConfig } from '../observability/config.ts';
import { sendTelegram } from '../observability/telegram.ts';
import { campaignEngagement, minimumSessions } from './engagement.ts';
import { connectStore } from '../analytics/store.ts';
import type { CareerStore } from './store.ts';

const empty = (): DeliveryLog => ({
  revision: 0,
  updatedAt: 0,
  lastScheduledAt: null,
  lastManualAt: null,
  entries: [],
  attempts: [],
});
const minute = 60_000;
const cooldown = 15 * minute;
const ttl = 90 * dayMs;
export type Trigger = 'schedule' | 'manual';
const privateLink = 'https://mazhar-portfolio-gamma.vercel.app/admin/analytics#';

export function notificationStatus(
  settings: Settings,
  state: DeliveryLog | null,
  config: ObserveConfig,
  now: number
): CareerDeliveryStatus {
  const entries = state?.entries.filter((entry) => now - entry.at < ttl);
  const latest = entries
    ?.filter((entry) => entry.state !== 'Pending')
    .sort((a, b) => b.at - a.at)[0];
  return {
    state: !settings.enabled
      ? 'Disabled'
      : !config.telegram
        ? 'Unknown'
        : entries?.some((entry) => entry.state === 'Pending')
          ? 'Pending'
          : (latest?.state ?? 'Configured'),
    telegramConfigured: Boolean(config.telegram),
    scheduler:
      state?.lastScheduledAt && now - state.lastScheduledAt <= 18 * minute
        ? 'Recent scheduled report'
        : 'Unknown',
    scheduledAt: state?.lastScheduledAt ?? null,
    manualAt: state?.lastManualAt ?? null,
    pending: entries?.filter((entry) => entry.state === 'Pending').length ?? 0,
    lastDelivery: latest ? { state: latest.state, at: latest.at, attempts: latest.attempts } : null,
  };
}

function queued(id: string, message: string, now: number, expiresAt: number): Delivery {
  return { id, message, state: 'Pending', at: now, attempts: 0, retryAt: now, expiresAt };
}

export function dueNotice(reminder: Reminder, settings: Settings, now: number) {
  if (
    reminder.completedAt !== null ||
    (reminder.type === 'Interview reminder' && !settings.interviews)
  )
    return null;
  const due = Date.parse(reminder.snoozedUntil ?? reminder.dueAt);
  const advance =
    reminder.type === 'Interview reminder' && !reminder.snoozedUntil ? 60 * minute : 0;
  const expiry = due + (reminder.type === 'Interview reminder' ? 3 * 60 * minute : 3 * dayMs);
  if (now < due - advance || now >= expiry) return null;
  const key = createHash('sha256')
    .update(reminder.id + ':' + due + ':' + reminder.type)
    .digest('hex');
  return queued(
    key,
    `CAREER INTELLIGENCE\n\n${reminder.type}\n\nReview in the private dashboard\n${privateLink}follow-ups`,
    now,
    expiry
  );
}

export function quietHours(settings: Settings, now: number) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: settings.timezone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(now)
  );
  const { quietStart: start, quietEnd: end } = settings;
  return start < end ? hour >= start && hour < end : start > end && (hour >= start || hour < end);
}

export function eligibleDelivery(log: DeliveryLog, settings: Settings, now: number) {
  if (quietHours(settings, now) || log.attempts.some((at) => now - at < cooldown)) return undefined;
  const today = localDate(now, settings.timezone);
  if (
    log.attempts.filter((at) => localDate(at, settings.timezone) === today).length >=
    settings.dailyLimit
  )
    return undefined;
  return log.entries.find(
    (entry) =>
      entry.state === 'Pending' &&
      !entry.leaseAt &&
      entry.retryAt <= now &&
      entry.expiresAt > now &&
      entry.attempts < 3
  );
}

async function save(store: CareerStore, log: DeliveryLog, settings: Settings, now: number) {
  const previous = log.revision;
  log.revision++;
  log.updatedAt = now;
  const result = await store.commit({
    checks: [
      { bucket: 'delivery', id: 'state', revision: previous },
      { bucket: 'settings', id: 'owner', revision: settings.revision },
    ],
    changes: [{ bucket: 'delivery', id: 'state', value: log, expires: ttl / 1000 }],
  });
  return result === 'ok';
}

function mondayOf(day: string) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

async function summaryNotices(
  store: CareerStore,
  settings: Settings,
  now: number,
  signal: AbortSignal,
  retentionDays: number
) {
  const notices: Delivery[] = [];
  const end = now;
  const start = now - 7 * dayMs;
  const week = mondayOf(localDate(now, settings.timezone));
  const rows = await store.list('summaries');
  const weekStart = localDate(start, settings.timezone);
  if (settings.weekly) {
    const submissions = rows.filter((row) => (row.milestones.submitted ?? '') >= weekStart).length;
    notices.push(
      queued(
        'weekly:' + week,
        `CAREER INTELLIGENCE\n\nWeekly career summary\n${submissions} recorded applications in the last 7 days.\n\n${privateLink}career-overview`,
        now,
        now + 2 * dayMs
      )
    );
  }
  const campaigns = new Set(rows.flatMap((row) => (row.campaignId ? [row.campaignId] : [])));
  if (campaigns.size && (settings.campaignSummary || settings.campaignMilestones)) {
    const activity = await campaignEngagement(
      connectStore(signal),
      { range: '7d', start, end, asOf: now },
      retentionDays,
      now
    );
    const groups = activity.campaigns.filter((row) => campaigns.has(row.label));
    const sessions = groups.reduce((total, group) => total + group.sessions, 0);
    if (settings.campaignSummary && sessions >= minimumSessions)
      notices.push(
        queued(
          'campaign-summary:' + week,
          `CAREER INTELLIGENCE\n\nWeekly anonymous campaign activity\n${sessions} tracked sessions on application campaign links.\n\n${privateLink}conversions`,
          now,
          now + 2 * dayMs
        )
      );
    if (settings.campaignMilestones && groups.some((group) => group.sessions >= 20))
      notices.push(
        queued(
          'campaign-reach:' + week,
          `CAREER INTELLIGENCE\n\nAn application campaign reached 20 anonymous sessions over 7 days.\n\n${privateLink}conversions`,
          now,
          now + 2 * dayMs
        )
      );
  }
  return notices;
}

export async function processCareerNotifications(
  store: CareerStore,
  config: ObserveConfig,
  trigger: Trigger,
  now: number,
  signal: AbortSignal,
  retentionDays: number,
  send = fetch
) {
  const settings = (await store.read('settings', 'owner')) ?? defaultSettings;
  if (!settings.enabled || !config.telegram) return;
  const [saved, reminders] = await Promise.all([
    store.read('delivery', 'state'),
    store.dueReminders(now, settings.interviews),
  ]);
  const log = saved ?? empty();
  const day = localDate(now, settings.timezone);
  const previousMarker = trigger === 'schedule' ? log.lastScheduledAt : log.lastManualAt;
  if (previousMarker && now - previousMarker < 60_000) return;
  if (trigger === 'schedule') log.lastScheduledAt = now;
  else log.lastManualAt = now;
  log.attempts = log.attempts.filter((at) => now - at < 2 * dayMs);
  // A crash after acceptance leaves an ambiguous claim. Do not resend that delivery.
  log.entries = log.entries.filter((entry) => now - entry.at < ttl);
  for (const entry of log.entries) {
    if (
      entry.state === 'Pending' &&
      (entry.expiresAt <= now || (entry.leaseAt && now - entry.leaseAt > 2 * minute))
    ) {
      entry.state = 'Failed';
      entry.at = now;
      delete entry.leaseAt;
    }
  }
  const due = reminders
    .flatMap((row) => dueNotice(row, settings, now) ?? [])
    .sort((a, b) => a.expiresAt - b.expiresAt || a.id.localeCompare(b.id));
  if (
    log.evaluatedDay !== day &&
    (settings.weekly || settings.campaignSummary || settings.campaignMilestones)
  ) {
    log.evaluatedDay = day;
    due.push(...(await summaryNotices(store, settings, now, signal, retentionDays)));
  }
  const live = new Set(due.map((item) => item.id));
  log.entries = log.entries.filter(
    (entry) =>
      entry.state !== 'Pending' ||
      entry.leaseAt ||
      !/^[a-f0-9]{64}$/.test(entry.id) ||
      live.has(entry.id)
  );
  const known = new Set(log.entries.map((item) => item.id));
  for (const item of due) {
    if (
      log.entries.length >= 500 ||
      log.entries.filter((entry) => entry.state === 'Pending').length >= 20
    )
      break;
    if (!known.has(item.id)) log.entries.push(item);
  }
  const claimed = eligibleDelivery(log, settings, now);
  if (claimed) {
    claimed.leaseAt = now;
    claimed.attempts++;
    log.attempts.push(now);
  }
  if (!(await save(store, log, settings, now)) || !claimed) return;
  const result = await sendTelegram(config.telegram, claimed.message, send);
  for (let attempt = 0; attempt < 3; attempt++) {
    const latest = await store.read('delivery', 'state');
    const entry = latest?.entries.find((item) => item.id === claimed.id && item.leaseAt === now);
    if (!latest || !entry) return;
    entry.state =
      result === 'accepted'
        ? 'Delivered'
        : result === 'retry' && entry.attempts < 3
          ? 'Pending'
          : 'Failed';
    entry.retryAt = now + (entry.attempts === 1 ? 5 : 30) * minute;
    entry.at = now;
    delete entry.leaseAt;
    const currentSettings = (await store.read('settings', 'owner')) ?? defaultSettings;
    if (await save(store, latest, currentSettings, now)) return;
  }
}
