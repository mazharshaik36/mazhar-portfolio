import { useState } from 'react';
import type { FormEvent } from 'react';
import { localDate, statuses } from '../../../shared/career';
import type {
  Application,
  ApplicationSummary,
  AssessmentSummary,
  Reminder,
} from '../../../shared/career';
import type { Campaign, PageOf } from '../../../shared/intelligence';
import { campaignUrl } from '../../../shared/intelligence';
import { errorMessage } from '../client';
import type { SectionProps } from '../client';
import { Pager, Panel, SelectField, StateMessage } from '../ui';
import ApplicationEditor from './ApplicationEditor';
import ReminderEditor from './ReminderEditor';
import type { CareerContext } from './client';
import { careerWrite, exportApplications, updateReminder, useCareer } from './client';
import { ApplicationLink, Bars, CampaignRates, CareerDialog, SourceFilter } from './presentation';
import { applicationLink, optionList, timestamp, milestoneFields } from './display';
import type { PortfolioMetrics } from './display';

const initial = { search: '', source: '', status: '', sort: 'updated', archive: 'active' };
const uid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
type Detail = {
  record: Application;
  reminders: Reminder[];
  timezone: string;
  followUpDays: number;
  campaign: Campaign | null;
  assessment: AssessmentSummary | null;
  updatedAt: number;
};

function ApplicationDetail({
  id,
  revision,
  close,
  changed,
}: {
  id: string;
  revision: number;
  close: () => void;
  changed: () => void;
}) {
  const [mode, setMode] = useState<'detail' | 'edit' | 'reminder' | 'delete'>('detail');
  const [reminderNow, setReminderNow] = useState(0);
  const [metrics, setMetrics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const detail = useCareer<Detail>('career-application', new URLSearchParams({ id }), revision);
  const context = useCareer<CareerContext>(
    mode === 'edit' ? 'career-context' : null,
    undefined,
    revision
  );
  const campaign = detail.data?.campaign;
  const engagement = useCareer<PortfolioMetrics>(
    metrics && campaign ? 'career-engagement' : null,
    new URLSearchParams({ campaign: campaign?.id ?? '', range: '30d' }),
    revision
  );

  async function run(input: object, deleted = false) {
    setBusy(true);
    setError('');
    try {
      await careerWrite(input);
      changed();
      if (deleted) close();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const data = detail.data;
  const row = data?.record;
  const timeline =
    row && data
      ? [
          ...row.history.map((item) => ({
            when: new Date(item.at).toISOString(),
            label: item.from ? item.from + ' → ' + item.to : 'Created · ' + item.to,
            timed: true,
          })),
          ...milestoneFields.flatMap(([key, label]) =>
            row.milestones[key] ? [{ when: row.milestones[key]!, label, timed: false }] : []
          ),
          ...row.interviews.map((item) => ({
            when: item.at,
            label: (item.held ? 'Interview held · ' : 'Interview scheduled · ') + item.round,
            timed: true,
          })),
          ...data.reminders.map((item) => ({
            when: item.completedAt
              ? new Date(item.completedAt).toISOString()
              : (item.snoozedUntil ?? item.dueAt),
            label: (item.completedAt ? 'Completed · ' : 'Reminder · ') + item.title,
            timed: !item.dateOnly || Boolean(item.completedAt),
          })),
          ...(data.assessment
            ? [
                {
                  when: new Date(data.assessment.createdAt).toISOString(),
                  label: 'Saved assessment · ' + data.assessment.title,
                  timed: true,
                },
              ]
            : []),
        ].sort((a, b) => b.when.localeCompare(a.when))
      : [];
  const title =
    mode === 'edit'
      ? 'Edit application'
      : mode === 'reminder'
        ? 'Add reminder'
        : mode === 'delete'
          ? 'Permanently delete application'
          : (row?.title ?? 'Application details');
  return (
    <CareerDialog title={title} close={close}>
      <StateMessage loading={detail.loading} error={detail.error || error} />
      {row &&
        data &&
        (mode === 'edit' ? (
          <>
            <StateMessage loading={context.loading} error={context.error} />
            {context.data && (
              <ApplicationEditor
                record={row}
                context={context.data}
                cancel={() => setMode('detail')}
                saved={() => {
                  setMode('detail');
                  changed();
                }}
              />
            )}
          </>
        ) : mode === 'reminder' ? (
          <ReminderEditor
            applicationId={row.id}
            links={[row]}
            timezone={data.timezone}
            followUpDays={data.followUpDays}
            now={reminderNow}
            close={() => setMode('detail')}
            saved={() => {
              setMode('detail');
              changed();
            }}
          />
        ) : mode === 'delete' ? (
          <>
            <p>
              Permanently delete the record for {row.title} at {row.company} and its linked
              reminders? Campaign history and saved assessments are kept.
            </p>
            <div className="career-actions career-submit">
              <button type="button" onClick={() => setMode('detail')} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(
                    {
                      operation: 'delete-application',
                      id,
                      revision: row.revision,
                      confirm: true,
                    },
                    true
                  )
                }
              >
                Delete permanently
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="career-stack">
              <strong>
                {row.company} · {row.status}
                {row.archivedAt !== null && ' · Archived'}
              </strong>
              <p>
                {[row.source, row.category, row.location, row.workplace, row.employment]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <small>
                Created {timestamp(row.createdAt, data.timezone)} · Updated{' '}
                {timestamp(row.updatedAt, data.timezone)}
              </small>
              {row.archivedAt !== null && (
                <small>
                  Archived {timestamp(row.archivedAt, data.timezone)}. Linked reminders are paused.
                </small>
              )}
              {row.posting && (
                <a
                  className="intelligence-link"
                  href={row.posting}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open job posting
                </a>
              )}
              {row.experience && <p>Experience sought · {row.experience}</p>}
              {(row.minPay !== null || row.maxPay !== null) && (
                <p>
                  Compensation · {row.currency} {row.minPay ?? 'Unspecified'} to{' '}
                  {row.maxPay ?? 'Unspecified'}
                </p>
              )}
              {(row.contactName || row.contact) && (
                <p>
                  Private contact · {[row.contactName, row.contact].filter(Boolean).join(' · ')}
                </p>
              )}
              {row.description && (
                <details>
                  <summary>Job description</summary>
                  <p className="career-notes">{row.description}</p>
                </details>
              )}
              {row.notes && (
                <details>
                  <summary>Private notes</summary>
                  <p className="career-notes">{row.notes}</p>
                </details>
              )}
              <div className="career-actions">
                <button type="button" disabled={busy} onClick={() => setMode('edit')}>
                  Edit application
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run({
                      operation: 'archive',
                      id,
                      revision: row.revision,
                      archived: row.archivedAt === null,
                    })
                  }
                >
                  {row.archivedAt === null ? 'Archive application' : 'Restore application'}
                </button>
                {row.archivedAt !== null && (
                  <button type="button" disabled={busy} onClick={() => setMode('delete')}>
                    Delete application
                  </button>
                )}
                <a className="intelligence-link" href={'#job-match/application/' + row.id}>
                  Assess job match
                </a>
                {data.assessment && (
                  <a className="intelligence-link" href={'#job-match/' + data.assessment.id}>
                    View saved assessment
                  </a>
                )}
              </div>
            </div>
            <Panel
              title="Follow-ups"
              action={
                row.archivedAt === null && (
                  <button
                    type="button"
                    onClick={() => {
                      setReminderNow(Date.now());
                      setMode('reminder');
                    }}
                  >
                    Add reminder
                  </button>
                )
              }
            >
              {data.reminders.length ? (
                <ul className="career-list">
                  {data.reminders.map((item) => (
                    <li key={item.id} className="career-actions">
                      <span>
                        {item.title} ·{' '}
                        {item.dateOnly
                          ? localDate(Date.parse(item.snoozedUntil ?? item.dueAt), data.timezone)
                          : timestamp(item.snoozedUntil ?? item.dueAt, data.timezone)}
                      </span>
                      {item.completedAt ? (
                        <small>Completed</small>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setBusy(true);
                            setError('');
                            void updateReminder(item, { completed: true })
                              .then(changed)
                              .catch((error) => setError(errorMessage(error)))
                              .finally(() => setBusy(false));
                          }}
                        >
                          Complete
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <StateMessage empty="No linked reminders." />
              )}
            </Panel>
            <Panel
              title="Campaign attribution"
              subtitle="Anonymous portfolio engagement is measured separately from hiring milestones."
            >
              {campaign ? (
                <>
                  <p>{campaign.name}</p>
                  <div className="career-actions">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(campaignUrl(campaign, location.origin))
                          .then(
                            () => setMessage('Campaign link copied.'),
                            () =>
                              setMessage(
                                'Clipboard unavailable. Open the link to copy the address.'
                              )
                          );
                      }}
                    >
                      Copy campaign link
                    </button>
                    <a
                      className="intelligence-link"
                      href={campaignUrl(campaign, location.origin)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open campaign link
                    </a>
                    <button
                      type="button"
                      aria-expanded={metrics}
                      onClick={() => setMetrics((value) => !value)}
                    >
                      {' '}
                      {metrics ? 'Hide engagement' : 'View engagement'}
                    </button>
                  </div>
                  {metrics && (
                    <>
                      <StateMessage loading={engagement.loading} error={engagement.error} />
                      {engagement.data && (
                        <>
                          <p>
                            Last 30 days · {engagement.data.overall.sessions} sessions ·{' '}
                            {engagement.data.overall.visitors} anonymous visitors
                          </p>
                          <CampaignRates
                            caption="Campaign engagement rates"
                            rows={[{ ...engagement.data.overall, label: campaign.name }]}
                          />
                          <Bars
                            values={engagement.data.daily.map((day) => [day.label, day.sessions])}
                          />
                        </>
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {row.campaignId
                      ? 'The linked campaign was removed. Historical engagement remains anonymous.'
                      : 'Choose an existing campaign in Edit application or create an opaque link.'}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run({
                        operation: 'campaign',
                        id,
                        revision: row.revision,
                        campaignId: crypto.randomUUID(),
                      })
                    }
                  >
                    Create campaign link
                  </button>
                </>
              )}
              {message && <p role="status">{message}</p>}
            </Panel>
            <Panel title="Application timeline">
              <ol className="career-list">
                {timeline.map((item, index) => (
                  <li key={item.when + index}>
                    <strong>{item.label}</strong> ·{' '}
                    <time dateTime={item.when}>
                      {item.timed ? timestamp(item.when, data.timezone) : item.when.slice(0, 10)}
                    </time>
                  </li>
                ))}
              </ol>
            </Panel>
          </>
        ))}
    </CareerDialog>
  );
}

export default function Applications({ revision, onUpdated }: SectionProps) {
  const [filters, setFilters] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [board, setBoard] = useState(false);
  const [add, setAdd] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const changed = () => setVersion((value) => value + 1);
  const selected = location.hash.split('/')[1] ?? '';
  const detailOpen = uid.test(selected);
  const params = new URLSearchParams({ page: String(page), pageSize: String(size) });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const {
    data,
    loading,
    error: loadError,
  } = useCareer<PageOf<ApplicationSummary> & { updatedAt: number }>(
    'career-applications',
    params,
    revision + version,
    onUpdated
  );
  const context = useCareer<CareerContext>(
    add ? 'career-context' : null,
    undefined,
    revision + version
  );
  function apply(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setFilters(draft);
  }
  return (
    <div className="career-stack">
      <Panel
        title="Application tracker"
        action={
          <div className="career-actions">
            <button type="button" onClick={() => setAdd(true)}>
              Add application
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                void exportApplications(params).catch((cause) => setError(errorMessage(cause)));
              }}
            >
              Export CSV
            </button>
          </div>
        }
      >
        <form className="career-form" onSubmit={apply}>
          <div className="career-grid">
            <label>
              Search applications
              <input
                value={draft.search}
                maxLength={100}
                placeholder="Company, title or role"
                onChange={(event) => setDraft({ ...draft, search: event.currentTarget.value })}
              />
            </label>
            <SourceFilter
              value={draft.source}
              onChange={(source) => setDraft({ ...draft, source })}
            />
            <SelectField
              label="Status"
              value={draft.status}
              options={[['', 'All statuses'], ...optionList(statuses)]}
              onChange={(status) => setDraft({ ...draft, status })}
            />
            <SelectField
              label="Archive"
              value={draft.archive}
              options={[
                ['active', 'Current'],
                ['archived', 'Archived'],
                ['all', 'All records'],
              ]}
              onChange={(archive) => setDraft({ ...draft, archive })}
            />
            <SelectField
              label="Sort applications"
              value={draft.sort}
              options={[
                ['updated', 'Recently updated'],
                ['oldest', 'Oldest created'],
                ['company', 'Company'],
                ['submitted', 'Latest submission'],
              ]}
              onChange={(sort) => setDraft({ ...draft, sort })}
            />
            <div className="career-actions career-filter-actions">
              <button type="submit">Apply Filters</button>
              <button
                type="button"
                onClick={() => {
                  setDraft(initial);
                  setFilters(initial);
                  setPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </form>
        <div className="career-actions">
          <button type="button" aria-pressed={!board} onClick={() => setBoard(false)}>
            Table
          </button>
          <button type="button" aria-pressed={board} onClick={() => setBoard(true)}>
            Kanban
          </button>
        </div>
        <StateMessage
          loading={loading}
          error={loadError || error}
          empty={
            data && !data.records.length
              ? 'No applications match these filters. Add a saved opportunity or a submitted application.'
              : undefined
          }
        />
        {data?.records.length ? (
          board ? (
            <div className="career-board" aria-label="Application stages on this page">
              {statuses.map((status) => {
                const rows = data.records.filter((row) => row.status === status);
                return (
                  <section key={status}>
                    <h3>
                      {status} ({rows.length})
                    </h3>
                    <ul className="career-list">
                      {rows.map((row) => (
                        <li key={row.id}>
                          <ApplicationLink row={row} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          ) : (
            <div
              className="career-table-wrap"
              role="region"
              aria-label="Application records"
              tabIndex={0}
            >
              <table className="intelligence-table">
                <thead>
                  <tr>
                    <th scope="col">Application</th>
                    <th scope="col">Status</th>
                    <th scope="col">Source</th>
                    <th scope="col">Submitted</th>
                    <th scope="col">Response</th>
                    <th scope="col">Interviews held</th>
                  </tr>
                </thead>
                <tbody>
                  {data.records.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">
                        <ApplicationLink row={row} />
                      </th>
                      <td>{row.status}</td>
                      <td>{row.source}</td>
                      <td>{row.milestones.submitted ?? '—'}</td>
                      <td>{row.milestones.response ?? '—'}</td>
                      <td>{row.interviews.filter((round) => round.held).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
        <Pager
          data={data}
          size={size}
          loading={loading}
          name="Application pages"
          onPage={setPage}
          onSize={(value) => {
            setSize(value);
            setPage(1);
          }}
        />
      </Panel>
      {add && (
        <CareerDialog title="Add application" close={() => setAdd(false)}>
          <StateMessage loading={context.loading} error={context.error} />
          {context.data && (
            <ApplicationEditor
              context={context.data}
              cancel={() => setAdd(false)}
              saved={(record) => {
                setAdd(false);
                changed();
                location.hash = applicationLink(record.id);
              }}
            />
          )}
        </CareerDialog>
      )}
      {detailOpen && !add && (
        <ApplicationDetail
          key={selected}
          id={selected}
          revision={revision + version}
          changed={changed}
          close={() => {
            location.hash = 'applications';
          }}
        />
      )}
    </div>
  );
}
