import { useState } from 'react';
import type { FormEvent } from 'react';
import { careerLimits } from '../../../shared/career';
import type { Settings, CareerDeliveryStatus } from '../../../shared/career';
import { errorMessage } from '../client';
import { Panel, StateMessage } from '../ui';
import { careerWrite, exportApplications, useCareer } from './client';
import { sourceOptions, timestamp } from './display';

type Data = {
  settings: Settings;
  status: CareerDeliveryStatus;
  counts: number[];
  updatedAt: number;
};
const controls = [
  ['enabled', 'Enable career Telegram notifications'],
  ['interviews', 'Notify up to one hour before a linked interview reminder'],
  ['weekly', 'Weekly career summary'],
  ['campaignSummary', 'Weekly anonymous application campaign summary'],
  ['campaignMilestones', 'Anonymous campaign milestone (20 sessions in seven days)'],
] as const;

export default function CareerSettings({ revision }: { revision: number }) {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const result = useCareer<Data>('career-settings', undefined, revision + version);
  const data = result.data;
  async function run(step: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await step();
      setMessage(message);
      setVersion((value) => value + 1);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? '');
    void run(
      () =>
        careerWrite({
          operation: 'settings',
          revision: data.settings.revision,
          fields: {
            source: value('source'),
            timezone: value('timezone'),
            followUpDays: Number(value('followUpDays')),
            quietStart: Number(value('quietStart')),
            quietEnd: Number(value('quietEnd')),
            dailyLimit: Number(value('dailyLimit')),
            ...Object.fromEntries(controls.map(([key]) => [key, form.has(key)])),
          },
        }),
      'Career settings saved.'
    );
  }
  return (
    <Panel title="Career preferences">
      <StateMessage loading={result.loading} error={result.error || error} />
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <form className="career-form" key={data.settings.revision} onSubmit={submit}>
            <fieldset className="career-grid" disabled={busy}>
              <legend>Application defaults</legend>
              <label>
                Default application source
                <select name="source" defaultValue={data.settings.source}>
                  {sourceOptions.map(([value]) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label>
                Display timezone
                <input
                  name="timezone"
                  defaultValue={data.settings.timezone}
                  maxLength={60}
                  required
                />
              </label>
              <label>
                Default follow-up interval (days)
                <input
                  name="followUpDays"
                  type="number"
                  min="1"
                  max="90"
                  defaultValue={data.settings.followUpDays}
                  required
                />
              </label>
            </fieldset>
            <fieldset className="career-grid" disabled={busy}>
              <legend>Career Telegram notifications</legend>
              {controls.map(([key, label]) => (
                <label className="career-full" key={key}>
                  <input name={key} type="checkbox" defaultChecked={data.settings[key]} /> {label}
                </label>
              ))}
              <label>
                Quiet hours start (0–23)
                <input
                  name="quietStart"
                  type="number"
                  min="0"
                  max="23"
                  defaultValue={data.settings.quietStart}
                  required
                />
              </label>
              <label>
                Quiet hours end (0–23)
                <input
                  name="quietEnd"
                  type="number"
                  min="0"
                  max="23"
                  defaultValue={data.settings.quietEnd}
                  required
                />
              </label>
              <label>
                Daily delivery attempt limit
                <input
                  name="dailyLimit"
                  type="number"
                  min="1"
                  max="5"
                  defaultValue={data.settings.dailyLimit}
                  required
                />
              </label>
              <small className="career-full">
                Use the same hour twice to disable quiet hours. Existing System Health alert
                settings are managed in System Health.
              </small>
            </fieldset>
            <div className="career-actions">
              <button type="submit" disabled={busy}>
                Save career settings
              </button>
            </div>
          </form>
          <div className="career-stack">
            <h3>Delivery status</h3>
            <p>
              {data.status.state} · Telegram{' '}
              {data.status.telegramConfigured ? 'configured' : 'unavailable'} · Scheduler{' '}
              {data.status.scheduler}
              {data.status.pending ? ' · ' + data.status.pending + ' pending' : ''}
            </p>
            {data.status.scheduledAt && (
              <p>
                Last scheduled report · {timestamp(data.status.scheduledAt, data.settings.timezone)}
              </p>
            )}
            {data.status.manualAt && (
              <p>
                Last manual processing · {timestamp(data.status.manualAt, data.settings.timezone)}
              </p>
            )}
            {data.status.lastDelivery && (
              <p>
                Last delivery · {data.status.lastDelivery.state} ·{' '}
                {timestamp(data.status.lastDelivery.at, data.settings.timezone)}
              </p>
            )}
            <div className="career-actions">
              <button
                type="button"
                disabled={busy || !data.settings.enabled || !data.status.telegramConfigured}
                onClick={() =>
                  void run(
                    () => careerWrite({ operation: 'process-notifications' }),
                    'Processing finished. Review delivery status for any accepted notification.'
                  )
                }
              >
                Process eligible notifications
              </button>
            </div>
          </div>
          <div className="career-stack">
            <h3>Career data and usage</h3>
            <p>
              {data.counts[0]} applications of {careerLimits.active} current and{' '}
              {careerLimits.archived} archived slots · {data.counts[1]}/{careerLimits.assessments}{' '}
              saved assessments · {data.counts[2]}/{careerLimits.reminders} reminders.
            </p>
            <p>
              Up to three Gemini assessment attempts in a 24-hour career window, within the shared
              AI quota. Cached matches and fallback assessments are available separately.
            </p>
            <div className="career-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(exportApplications, 'Application CSV prepared.')}
              >
                Export all application summaries
              </button>
              <a className="intelligence-link" href="#applications">
                Manage applications and archives
              </a>
              <a className="intelligence-link" href="#job-match">
                Manage saved assessments
              </a>
              <a className="intelligence-link" href="#follow-ups">
                Manage reminders
              </a>
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}
