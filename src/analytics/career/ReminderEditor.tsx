import { useState } from 'react';
import type { FormEvent } from 'react';
import { localDate, reminderTypes } from '../../../shared/career';
import type { Reminder } from '../../../shared/career';
import { errorMessage } from '../client';
import { StateMessage } from '../ui';
import { careerWrite } from './client';
import { fromLocalInput, localInput } from './display';

export default function ReminderEditor({
  record,
  applicationId,
  links,
  timezone,
  followUpDays,
  now,
  close,
  saved,
}: {
  record?: Reminder;
  applicationId?: string;
  links: { id: string; title: string; company: string; archivedAt?: number | null }[];
  timezone: string;
  followUpDays: number;
  now: number;
  close: () => void;
  saved: () => void;
}) {
  const [id] = useState(() => record?.id ?? crypto.randomUUID());
  const [dateOnly, setDateOnly] = useState(record?.dateOnly ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const defaultAt = record?.dueAt ?? now + followUpDays * 86_400_000;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? '');
    setBusy(true);
    setError('');
    try {
      await careerWrite({
        operation: 'reminder',
        id,
        revision: record?.revision ?? 0,
        fields: {
          title: value('title'),
          type: value('type'),
          applicationId: value('application') || null,
          dueAt: fromLocalInput(value('due') + (dateOnly ? 'T09:00' : ''), timezone),
          dateOnly,
          snoozedUntil: value('snoozed') ? fromLocalInput(value('snoozed'), timezone) : null,
          completed: form.has('completed'),
        },
      });
      saved();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="career-form" onSubmit={(event) => void submit(event)}>
      <fieldset className="career-grid" disabled={busy}>
        <legend>Reminder · {timezone}</legend>
        <label>
          Reminder title
          <input name="title" maxLength={100} defaultValue={record?.title} required />
        </label>
        <label>
          Reminder type
          <select name="type" defaultValue={record?.type ?? reminderTypes[0]}>
            {reminderTypes.map((row) => (
              <option key={row}>{row}</option>
            ))}
          </select>
        </label>
        <label>
          Related application
          <select name="application" defaultValue={record?.applicationId ?? applicationId ?? ''}>
            <option value="">No application</option>
            {links
              .filter((row) => !row.archivedAt || row.id === record?.applicationId)
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.title} · {row.company}
                </option>
              ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={dateOnly}
            onChange={(event) => setDateOnly(event.currentTarget.checked)}
          />{' '}
          Date only
        </label>
        <label>
          Due {dateOnly ? 'date' : 'date and time'}
          <input
            key={String(dateOnly)}
            name="due"
            required
            type={dateOnly ? 'date' : 'datetime-local'}
            defaultValue={
              dateOnly
                ? localDate(Date.parse(new Date(defaultAt).toISOString()), timezone)
                : localInput(defaultAt, timezone)
            }
          />
        </label>
        <label>
          Snooze until
          <input
            type="datetime-local"
            name="snoozed"
            defaultValue={record?.snoozedUntil ? localInput(record.snoozedUntil, timezone) : ''}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="completed"
            defaultChecked={record && record.completedAt !== null}
          />{' '}
          Completed
        </label>
        {dateOnly && <small>Due notifications begin at 9:00 in {timezone}.</small>}
      </fieldset>
      <StateMessage error={error} />
      <div className="career-actions career-submit">
        <button type="button" onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save reminder'}
        </button>
      </div>
    </form>
  );
}
