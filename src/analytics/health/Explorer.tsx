import { useEffect, useState } from 'react';
import { ArrowUpRight, BellRing } from 'lucide-react';
import { formatIst } from '../../../shared/analytics';
import { errorNames, resolutionNotes, serviceNames } from '../../../shared/observability';
import type {
  Alert,
  AlertReport,
  ErrorGroup,
  HealthPage,
  Incident,
  Span,
  TraceSummary,
} from '../../../shared/observability';
import PortfolioDialog, { DialogCloseButton } from '../../components/modals/PortfolioDialog';
import { duration, errorMessage, post, request, useNumbered } from '../client';
import type { SectionProps } from '../client';
import { ExportButton, Pager, Panel, SelectField, StateMessage } from '../ui';
import { RankChart } from '../Charts';
import { millis, stamp } from './format';

type Detail = { id: string; at: number; duration?: number };
type QueryProps = { query: string; props: SectionProps; version: number };

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <PortfolioDialog className="intelligence-modal" titleId="health-dialog-title" onClose={close}>
      <header className="case-study-header intelligence-modal-header">
        <h2 id="health-dialog-title">{title}</h2>
        <DialogCloseButton label={'Close ' + title.toLowerCase()} onClose={close} />
      </header>
      <section className="intelligence-modal-body" aria-label={title + ' content'} tabIndex={0}>
        {children}
      </section>
    </PortfolioDialog>
  );
}

function TraceDetails({ detail, close }: { detail: Detail; close: () => void }) {
  const [spans, setSpans] = useState<Span[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    const query = new URLSearchParams({ view: 'trace', id: detail.id, at: String(detail.at) });
    request('health', query, { signal: abort.signal })
      .then((response) => response.json() as Promise<{ spans: Span[] }>)
      .then((result) => {
        if (!abort.signal.aborted) setSpans(result.spans);
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) setError(errorMessage(cause));
      });
    return () => abort.abort();
  }, [detail.id, detail.at]);
  const width = Math.max(
    1,
    detail.duration ?? 0,
    ...(spans ?? []).map((span) => span.offset + span.duration)
  );
  return (
    <Modal title="Request trace" close={close}>
      <p className="health-code">{detail.id}</p>
      <p className="analytics-muted">
        {stamp(detail.at)} · {millis(width)}
      </p>
      <h3>Span waterfall</h3>
      <p>
        Each bar shows the measured start offset and duration. Overlapping sibling spans ran in
        parallel.
      </p>
      <StateMessage
        loading={!spans && !error}
        error={error}
        empty={
          spans && !spans.length ? 'No operation spans were recorded for this request.' : undefined
        }
      />
      <ol className="health-waterfall">
        {spans?.map((span) => (
          <li key={span.id}>
            <div>
              <strong>{span.operation}</strong>
              <span>
                Span {span.id} · Parent {span.parent === detail.id ? 'request' : span.parent}
              </span>
            </div>
            <div className="health-waterfall-track" aria-hidden="true">
              <i
                className={span.outcome === 'success' ? 'health-ok' : 'health-warn'}
                style={{
                  insetInlineStart: (span.offset * 100) / width + '%',
                  width: Math.max(0.4, (span.duration * 100) / width) + '%',
                }}
              />
            </div>
            <small>
              {span.offset} ms offset · {span.duration} ms · {span.outcome}
              {span.error !== 'none' ? ' · ' + errorNames[span.error] : ''}
            </small>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

function useList<T>(query: string, props: SectionProps, version: number) {
  return useNumbered<T>('health', query, props, 10, undefined, props.preferences.auto, version);
}

export function Traces({ query, props, version }: QueryProps) {
  const table = useList<TraceSummary>(query, props, version);
  const [selected, setSelected] = useState<TraceSummary>();
  return (
    <Panel
      title="Application request traces"
      subtitle="Sampled successful requests and preferential retention of failed, degraded, and slow requests."
      className="intelligence-table-panel"
    >
      <StateMessage
        error={table.error}
        loading={table.loading && !table.data}
        empty={
          table.data && !table.data.records.length
            ? 'No sampled traces match these filters.'
            : undefined
        }
      />
      {!!table.data?.records.length && (
        <table className="intelligence-table intelligence-responsive-table health-table">
          <thead>
            <tr>
              <th scope="col">Trace ID</th>
              <th scope="col">Endpoint</th>
              <th scope="col">Received (IST)</th>
              <th scope="col">Duration</th>
              <th scope="col">HTTP</th>
              <th scope="col">Dependencies</th>
              <th scope="col">Outcome</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {table.data.records.map((item) => (
              <tr key={item.id}>
                <th scope="row">
                  <code>{item.id.slice(0, 8)}</code>
                </th>
                <td data-label="Endpoint">{serviceNames[item.endpoint]}</td>
                <td data-label="Received">{stamp(item.at)}</td>
                <td data-label="Duration">{millis(item.duration)}</td>
                <td data-label="HTTP">{item.status}</td>
                <td data-label="Dependencies">{item.dependencies}</td>
                <td data-label="Outcome">{item.outcome}</td>
                <td>
                  <button type="button" onClick={() => setSelected(item)}>
                    View trace <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager
        data={table.data}
        size={table.size}
        loading={table.loading}
        onPage={table.go}
        onSize={table.resize}
        name="Trace pages"
      />
      {selected && <TraceDetails detail={selected} close={() => setSelected(undefined)} />}
    </Panel>
  );
}

function useMutation(props: SectionProps) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(body: object, success: string) {
    setBusy(true);
    setMessage('');
    try {
      await post('health-write', body);
      setRevision((value) => value + 1);
      setMessage(success);
      return true;
    } catch (cause) {
      setMessage(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { props: { ...props, revision: props.revision + revision }, busy, message, save };
}

type ErrorPage = HealthPage<ErrorGroup> & { trend: { at: number; count: number }[] };

export function Errors({ query, props, version }: QueryProps) {
  const mutations = useMutation(props);
  const table = useList<ErrorGroup>(query, mutations.props, version);
  const data = table.data as ErrorPage | undefined;
  const [error, setError] = useState<ErrorGroup>();
  const [trace, setTrace] = useState<Detail>();
  const params = new URLSearchParams(query);
  params.set('view', 'errors-export');
  return (
    <>
      <ExportButton action="health" query={params.toString()} />
      {data?.trend.length ? (
        <RankChart
          title="Recent error frequency"
          caption="Hourly operational errors in IST"
          data={data.trend
            .filter(({ count }) => count > 0)
            .slice(-24)
            .map(({ at, count }) => [formatIst(at), count])}
        />
      ) : null}
      <Panel
        title="Operational error groups"
        subtitle="Expected client rejections are excluded. Related faults use normalized categories and operation names."
        className="intelligence-table-panel"
      >
        {mutations.message && (
          <p className="analytics-state" role="status">
            {mutations.message}
          </p>
        )}
        <StateMessage
          error={table.error}
          loading={table.loading && !data}
          empty={
            data && !data.records.length ? 'No operational errors match these filters.' : undefined
          }
        />
        {!!data?.records.length && (
          <table className="intelligence-table intelligence-responsive-table health-table">
            <thead>
              <tr>
                <th scope="col">Category and service</th>
                <th scope="col">Occurrences</th>
                <th scope="col">First observed</th>
                <th scope="col">Last observed</th>
                <th scope="col">State</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.records.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    {errorNames[item.category]}
                    <small>
                      {serviceNames[item.service]} · {item.severity}
                    </small>
                  </th>
                  <td data-label="Occurrences">{item.count}</td>
                  <td data-label="First">{stamp(item.first)}</td>
                  <td data-label="Last">{stamp(item.last)}</td>
                  <td data-label="State">{item.state}</td>
                  <td>
                    <button type="button" onClick={() => setError(item)}>
                      Error details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager
          data={data}
          size={table.size}
          loading={table.loading}
          onPage={table.go}
          onSize={table.resize}
          name="Error pages"
        />
      </Panel>
      {error && !trace && (
        <Modal title="Error details" close={() => setError(undefined)}>
          <dl className="intelligence-details">
            <div>
              <dt>Category</dt>
              <dd>{errorNames[error.category]}</dd>
            </div>
            <div>
              <dt>Service</dt>
              <dd>{serviceNames[error.service]}</dd>
            </div>
            <div>
              <dt>Endpoint</dt>
              <dd>{serviceNames[error.endpoint]}</dd>
            </div>
            <div>
              <dt>Operation</dt>
              <dd>{error.operation}</dd>
            </div>
            <div>
              <dt>Occurrences</dt>
              <dd>{error.count}</dd>
            </div>
            <div>
              <dt>Deployment</dt>
              <dd>{error.deployment ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt>Related incident</dt>
              <dd>
                {error.incident ? (
                  <a
                    className="intelligence-link"
                    href="#system-health/incidents"
                    onClick={() => setError(undefined)}
                  >
                    {error.incident.slice(0, 8)}
                  </a>
                ) : (
                  'None recorded'
                )}
              </dd>
            </div>
          </dl>
          {mutations.message && <p role="status">{mutations.message}</p>}
          <div className="intelligence-dialog-actions">
            <button
              className="dialog-action"
              type="button"
              disabled={mutations.busy || error.state !== 'open'}
              onClick={() => {
                void mutations
                  .save(
                    { operation: 'error', id: error.id, state: 'acknowledged' },
                    'Error acknowledged.'
                  )
                  .then((result) => {
                    if (result) setError(undefined);
                  });
              }}
            >
              Acknowledge
            </button>
            <button
              className="dialog-action analytics-primary"
              type="button"
              disabled={mutations.busy || error.state === 'resolved'}
              onClick={() => {
                void mutations
                  .save({ operation: 'error', id: error.id, state: 'resolved' }, 'Error resolved.')
                  .then((result) => {
                    if (result) setError(undefined);
                  });
              }}
            >
              Resolve
            </button>
            <button
              className="dialog-action"
              type="button"
              disabled={!error.trace}
              onClick={() => setTrace(error.trace)}
            >
              Related trace
            </button>
          </div>
        </Modal>
      )}
      {trace && (
        <TraceDetails
          detail={trace}
          close={() => {
            setTrace(undefined);
            setError(undefined);
          }}
        />
      )}
    </>
  );
}

type IncidentPage = HealthPage<Incident> & {
  active: number;
  critical: number;
  acknowledged: number[];
  recovered: number[];
};
const mean = (times: number[]) =>
  times.length
    ? duration(Math.round(times.reduce((sum, value) => sum + value, 0) / times.length / 1000))
    : 'Unavailable';

export function Incidents({ query, props, version }: QueryProps) {
  const mutations = useMutation(props);
  const table = useList<Incident>(query, mutations.props, version);
  const data = table.data as IncidentPage | undefined;
  const [selected, setSelected] = useState<Incident>();
  const [note, setNote] = useState('');
  const [trace, setTrace] = useState<Detail>();
  return (
    <>
      {data && (
        <div className="analytics-panel health-summary">
          <span>
            Active <strong>{data.active}</strong>
          </span>
          <span>
            Critical <strong>{data.critical}</strong>
          </span>
          <span>
            Mean time to acknowledge <strong>{mean(data.acknowledged)}</strong>
          </span>
          <span>
            Mean time to recover <strong>{mean(data.recovered)}</strong>
          </span>
        </div>
      )}
      <Panel
        title="Incident history"
        subtitle="Active incidents and recently recovered or resolved incidents."
        className="intelligence-table-panel"
      >
        {mutations.message && (
          <p className="analytics-state" role="status">
            {mutations.message}
          </p>
        )}
        <StateMessage
          error={table.error}
          loading={table.loading && !data}
          empty={
            data && !data.records.length
              ? 'No incidents recorded in the selected period.'
              : undefined
          }
        />
        {!!data?.records.length && (
          <table className="intelligence-table intelligence-responsive-table health-table">
            <thead>
              <tr>
                <th scope="col">Incident</th>
                <th scope="col">Detected</th>
                <th scope="col">Severity</th>
                <th scope="col">State</th>
                <th scope="col">Duration</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.records.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    INC-{item.id.slice(0, 8).toUpperCase()}
                    <small>
                      {serviceNames[item.service]} · {item.issue}
                    </small>
                  </th>
                  <td data-label="Detected">{stamp(item.detectedAt)}</td>
                  <td data-label="Severity">{item.severity}</td>
                  <td data-label="State">{item.status}</td>
                  <td data-label="Duration">
                    {duration(
                      Math.max(
                        0,
                        Math.floor(
                          ((item.recoveredAt ?? item.resolvedAt ?? data.asOf) - item.openedAt) /
                            1000
                        )
                      )
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => {
                        setNote('');
                        setSelected(item);
                      }}
                    >
                      Incident details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager
          data={data}
          size={table.size}
          loading={table.loading}
          onPage={table.go}
          onSize={table.resize}
          name="Incident pages"
        />
      </Panel>
      {selected && !trace && (
        <Modal title="Incident details" close={() => setSelected(undefined)}>
          <p>
            <strong>
              {serviceNames[selected.service]} · {selected.issue}
            </strong>
          </p>
          <p>{selected.evidence}</p>
          <dl className="intelligence-details">
            <div>
              <dt>Detected</dt>
              <dd>{stamp(selected.detectedAt)}</dd>
            </div>
            <div>
              <dt>Opened</dt>
              <dd>{stamp(selected.openedAt)}</dd>
            </div>
            <div>
              <dt>Acknowledged</dt>
              <dd>{stamp(selected.acknowledgedAt)}</dd>
            </div>
            <div>
              <dt>Recovered</dt>
              <dd>{stamp(selected.recoveredAt)}</dd>
            </div>
            <div>
              <dt>Resolved</dt>
              <dd>{stamp(selected.resolvedAt)}</dd>
            </div>
            <div>
              <dt>Resolution note</dt>
              <dd>{selected.notes ?? '—'}</dd>
            </div>
            <div>
              <dt>Related error group</dt>
              <dd>{selected.errorGroup ?? 'None recorded'}</dd>
            </div>
          </dl>
          {selected.status !== 'resolved' && (
            <SelectField
              label="Resolution note"
              value={note}
              options={[
                ['', 'No note'],
                ...resolutionNotes.map((value) => [value, value] as const),
              ]}
              onChange={setNote}
            />
          )}
          {mutations.message && <p role="status">{mutations.message}</p>}
          <div className="intelligence-dialog-actions">
            <button
              className="dialog-action"
              type="button"
              disabled={mutations.busy || selected.status !== 'open'}
              onClick={() => {
                void mutations
                  .save(
                    { operation: 'incident', id: selected.id, state: 'acknowledge' },
                    'Incident acknowledged.'
                  )
                  .then((result) => {
                    if (result) setSelected(undefined);
                  });
              }}
            >
              Acknowledge
            </button>
            <button
              className="dialog-action analytics-primary"
              type="button"
              disabled={mutations.busy || selected.status === 'resolved'}
              onClick={() => {
                void mutations
                  .save(
                    {
                      operation: 'incident',
                      id: selected.id,
                      state: 'resolve',
                      note: note || undefined,
                    },
                    'Incident resolved.'
                  )
                  .then((result) => {
                    if (result) setSelected(undefined);
                  });
              }}
            >
              Resolve
            </button>
            <button
              className="dialog-action"
              type="button"
              disabled={!selected.trace}
              onClick={() => setTrace(selected.trace)}
            >
              Related trace
            </button>
          </div>
        </Modal>
      )}
      {trace && (
        <TraceDetails
          detail={trace}
          close={() => {
            setTrace(undefined);
            setSelected(undefined);
          }}
        />
      )}
    </>
  );
}

function AlertForm({
  data,
  busy,
  save,
}: {
  data: AlertReport;
  busy: boolean;
  save: ReturnType<typeof useMutation>['save'];
}) {
  const [severity, setSeverity] = useState(data.settings.minimumSeverity);
  const [cooldown, setCooldown] = useState(String(data.settings.cooldownMinutes));
  return (
    <form
      className="intelligence-inline-filters health-alert-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(
          { operation: 'settings', minimumSeverity: severity, cooldownMinutes: Number(cooldown) },
          'Alert preferences saved.'
        );
      }}
    >
      <SelectField
        label="Minimum severity"
        value={severity}
        options={[
          ['warning', 'Warning and critical'],
          ['critical', 'Critical only'],
        ]}
        onChange={(value) => setSeverity(value === 'critical' ? 'critical' : 'warning')}
      />
      <label className="intelligence-field">
        <span>Cooldown minutes</span>
        <input
          type="number"
          min="5"
          max="1440"
          required
          value={cooldown}
          onChange={(event) => setCooldown(event.currentTarget.value)}
        />
      </label>
      <button type="submit" className="analytics-primary" disabled={busy}>
        Save preferences
      </button>
      <button
        type="button"
        disabled={busy || !data.enabled || !data.schedulerConfigured}
        onClick={() =>
          void save(
            { operation: 'telegram-test' },
            'Test notification queued for the next monitor run.'
          )
        }
      >
        <BellRing size={15} aria-hidden="true" /> Send Test Notification
      </button>
    </form>
  );
}

export function Alerting({ query, props, version }: QueryProps) {
  const mutations = useMutation(props);
  const table = useList<Alert>(query, mutations.props, version);
  const data = table.data as AlertReport | undefined;
  return (
    <>
      <Panel
        title="Telegram configuration"
        subtitle="Notifications are queued from incidents and delivered by the authorized monitor runner."
      >
        <StateMessage error={table.error} loading={table.loading && !data} />
        {data && (
          <>
            <dl className="intelligence-details">
              <div>
                <dt>Credentials</dt>
                <dd>{data.configured ? 'Configured' : 'Not configured'}</dd>
              </div>
              <div>
                <dt>Alerting</dt>
                <dd>{data.enabled ? 'Enabled' : 'Disabled'}</dd>
              </div>
              <div>
                <dt>Monitor credential</dt>
                <dd>{data.schedulerConfigured ? 'Configured' : 'Not configured'}</dd>
              </div>
              <div>
                <dt>Last confirmed delivery</dt>
                <dd>{stamp(data.lastDelivered)}</dd>
              </div>
              {data.scheduler && (
                <>
                  <div>
                    <dt>Recurring scheduler</dt>
                    <dd>
                      {data.scheduler.provider === 'github'
                        ? 'GitHub Actions'
                        : 'Cloudflare Workers'}
                    </dd>
                  </div>
                  <div>
                    <dt>Last unattended report</dt>
                    <dd>
                      {data.scheduler.scheduled
                        ? stamp(data.scheduler.scheduled.evaluatedAt)
                        : 'Unverified'}
                    </dd>
                  </div>
                  <div>
                    <dt>Career notifications</dt>
                    <dd>{data.scheduler.career}</dd>
                  </div>
                </>
              )}
            </dl>
            <p className="analytics-muted">
              Incident alerts cover availability, Redis failures, Gemini quota, elevated API
              failures and latency, SLO warnings, and recovery.
            </p>
            {!data.configured && (
              <p className="analytics-muted">
                Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel. Set
                OBSERVABILITY_ALERTS_ENABLED to true after verifying the destination and configuring
                the external monitor.
              </p>
            )}
            <AlertForm
              key={data.settings.minimumSeverity + data.settings.cooldownMinutes}
              data={data}
              busy={mutations.busy}
              save={mutations.save}
            />
          </>
        )}
        {mutations.message && <p role="status">{mutations.message}</p>}
      </Panel>
      <Panel title="Alert delivery history" className="intelligence-table-panel">
        <StateMessage
          empty={data && !data.records.length ? 'No notifications have been queued.' : undefined}
        />
        {!!data?.records.length && (
          <table className="intelligence-table intelligence-responsive-table health-table">
            <thead>
              <tr>
                <th scope="col">Notification</th>
                <th scope="col">Queued</th>
                <th scope="col">Status</th>
                <th scope="col">Attempts</th>
                <th scope="col">Delivered</th>
              </tr>
            </thead>
            <tbody>
              {data.records.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    {item.kind}
                    {item.service && <small>{serviceNames[item.service]}</small>}
                  </th>
                  <td data-label="Queued">{stamp(item.at)}</td>
                  <td data-label="Status">
                    {item.status}
                    {item.reason ? ' · ' + item.reason : ''}
                  </td>
                  <td data-label="Attempts">{item.attempts}</td>
                  <td data-label="Delivered">{stamp(item.deliveredAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager
          data={data}
          size={table.size}
          loading={table.loading}
          onPage={table.go}
          onSize={table.resize}
          name="Alert pages"
        />
      </Panel>
    </>
  );
}
