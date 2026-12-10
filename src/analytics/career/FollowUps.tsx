import { useState } from 'react';
import { localDate, reminderGroup } from '../../../shared/career';
import type { Reminder } from '../../../shared/career';
import { errorMessage } from '../client';
import type { SectionProps } from '../client';
import { Panel, StateMessage } from '../ui';
import { careerWrite, updateReminder, useCareer } from './client';
import { ApplicationLink, CareerDialog } from './presentation';
import { timestamp } from './display';
import ReminderEditor from './ReminderEditor';

const groups = ['Due today', 'Overdue', 'Upcoming', 'Completed', 'Snoozed'] as const;
type FollowUpsData = {
  records: Reminder[];
  links: { id: string; company: string; title: string; archivedAt: number | null }[];
  paused: string[];
  timezone: string;
  followUpDays: number;
  updatedAt: number;
};

export default function FollowUps({ revision, onUpdated }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [group, setGroup] = useState<(typeof groups)[number]>('Due today');
  const [edit, setEdit] = useState<Reminder | 'new'>();
  const [deleting, setDeleting] = useState<Reminder>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const result = useCareer<FollowUpsData>(
    'career-followups',
    undefined,
    revision + version,
    onUpdated
  );
  const { data } = result;
  function changed() {
    setEdit(undefined);
    setDeleting(undefined);
    setVersion((value) => value + 1);
  }
  async function run(operation: () => Promise<unknown>) {
    setError('');
    setBusy(true);
    try {
      await operation();
      changed();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const rows =
    data?.records.filter((row) => reminderGroup(row, data.updatedAt, data.timezone) === group) ??
    [];
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 20)));
  return (
    <Panel
      title="Reminder queue"
      subtitle={data && 'Times shown in ' + data.timezone}
      action={
        <button type="button" disabled={!data} onClick={() => setEdit('new')}>
          Add reminder
        </button>
      }
    >
      <div className="career-actions" aria-label="Reminder categories">
        {groups.map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={group === item}
            onClick={() => {
              setGroup(item);
              setPage(1);
            }}
          >
            {item}
            {data &&
              ' (' +
                data.records.filter(
                  (row) => reminderGroup(row, data.updatedAt, data.timezone) === item
                ).length +
                ')'}
          </button>
        ))}
      </div>
      <StateMessage
        loading={result.loading}
        error={result.error || error}
        empty={data && !rows.length ? 'No reminders in this category.' : undefined}
      />
      {data && (
        <ul className="career-list">
          {rows.slice((current - 1) * 20, current * 20).map((row) => {
            const link = data.links.find((item) => item.id === row.applicationId);
            const at = row.snoozedUntil ?? row.dueAt;
            return (
              <li key={row.id} className="career-stack">
                <div>
                  <strong className={group === 'Overdue' ? 'career-overdue' : undefined}>
                    {row.title}
                  </strong>
                  <p>
                    {row.type} ·{' '}
                    {row.dateOnly && !row.snoozedUntil
                      ? localDate(Date.parse(at), data.timezone)
                      : timestamp(at, data.timezone)}
                    {link?.archivedAt && ' · Notifications paused while archived'}
                  </p>
                  {link && <ApplicationLink row={link} />}
                </div>
                <div className="career-actions">
                  <button type="button" disabled={busy} onClick={() => setEdit(row)}>
                    Edit / reschedule
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(() => updateReminder(row, { completed: row.completedAt === null }))
                    }
                  >
                    {row.completedAt === null ? 'Complete' : 'Reopen'}
                  </button>
                  {row.completedAt === null && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          updateReminder(row, {
                            snoozedUntil: new Date(Date.now() + 86_400_000).toISOString(),
                          })
                        )
                      }
                    >
                      Snooze 24h
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => setDeleting(row)}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > 20 && (
        <div className="career-actions">
          <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span>
            Page {current} of {Math.ceil(rows.length / 20)}
          </span>
          <button
            type="button"
            disabled={current * 20 >= rows.length}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
      {data && edit && (
        <CareerDialog
          title={edit === 'new' ? 'Add reminder' : 'Edit reminder'}
          close={() => setEdit(undefined)}
        >
          <ReminderEditor
            record={edit === 'new' ? undefined : edit}
            links={data.links}
            timezone={data.timezone}
            followUpDays={data.followUpDays}
            now={data.updatedAt}
            close={() => setEdit(undefined)}
            saved={changed}
          />
        </CareerDialog>
      )}
      {deleting && (
        <CareerDialog title="Delete reminder" close={() => setDeleting(undefined)}>
          <p>Permanently delete {deleting.title}?</p>
          <StateMessage error={error} />
          <div className="career-actions career-submit">
            <button type="button" disabled={busy} onClick={() => setDeleting(undefined)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  careerWrite({
                    operation: 'delete-reminder',
                    id: deleting.id,
                    revision: deleting.revision,
                    confirm: true,
                  })
                )
              }
            >
              Delete reminder
            </button>
          </div>
        </CareerDialog>
      )}
    </Panel>
  );
}
