import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Clock3, Download, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  activityPageSizes,
  analyticsApi,
  analyticsFavicon,
  analyticsPath,
  defaultActivityPageSize,
  deviceTypes,
  eventLabels,
  formatIst,
  istDate,
  projectLabels,
  trafficSources,
  visitorTypes,
} from '../../shared/analytics';
import type {
  Activity,
  ActivityPage,
  EventType,
  NumberedActivityPage,
  Point,
  Preset,
  Summary,
} from '../../shared/analytics';
import './dashboard.css';

type Page = ActivityPage & { asOf: number };
type Filters = {
  range: Preset;
  from: string;
  to: string;
  country: string;
  device: string;
  source: string;
  type: string;
  visitorType: string;
  q: string;
};
type Result = {
  key: string;
  displayKey: string;
  query: string;
  summary: Summary;
  page: NumberedActivityPage;
};
type PagePosition = { page: number; asOf?: number };
const initialFilters: Filters = {
  range: '7d',
  from: '',
  to: '',
  country: '',
  device: '',
  source: '',
  type: '',
  visitorType: '',
  q: '',
};
const ranges: [Preset, string][] = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['24h', 'Last 24 hours'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'],
  ['custom', 'Custom range'],
];
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const number = new Intl.NumberFormat('en-IN');
const cards: [keyof Summary['counts'], string][] = [
  ['visitors', 'Unique visitors'],
  ['pageViews', 'Page views'],
  ['sessions', 'Sessions'],
  ['returning', 'Returning visitors'],
  ['today', 'Visitors today'],
  ['yesterday', 'Visitors yesterday'],
  ['sevenDays', 'Visitors in the last 7 days'],
  ['thirtyDays', 'Visitors in the last 30 days'],
  ['averageEngagementSeconds', 'Avg. active time per session'],
  ['resumeClicks', 'Resume download clicks'],
  ['contactInteractions', 'Contact interactions'],
  ['aiInteractions', 'AI assistant interactions'],
];
const chartNames: [keyof Summary['charts'], string][] = [
  ['visitors', 'Visitors over time'],
  ['pageViews', 'Page views over time'],
  ['hourly', 'Page views by hour (IST)'],
  ['daily', 'Page views by weekday (IST)'],
  ['traffic', 'Traffic sources by session'],
  ['countries', 'Countries by session'],
  ['devices', 'Devices by session'],
  ['sections', 'Most viewed sections'],
  ['projects', 'Most viewed projects'],
  ['resume', 'Resume download clicks over time'],
  ['ai', 'AI feature engagement'],
];

function countryLabel(code?: string) {
  return code && code !== 'Unknown' ? (countryNames.of(code) ?? code) : 'Unknown';
}

function readable(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

async function request(action: string, params = new URLSearchParams(), init?: RequestInit) {
  const query = new URLSearchParams(params);
  query.set('action', action);
  const response = await fetch(`${analyticsApi}?${query}`, {
    ...init,
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (response.status === 401) {
    location.replace(analyticsPath);
    throw new Error('Your session has expired.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'Analytics is temporarily unavailable.');
  }
  return response;
}

function filtersQuery(filters: Filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && (filters.range === 'custom' || (key !== 'from' && key !== 'to')))
      params.set(key, value);
  }
  return params;
}

function post(action: string, body?: object) {
  return request(action, undefined, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Analytics is temporarily unavailable.';
}

function duration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  return `${mins}m ${seconds % 60}s`;
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function SessionJourney({ session }: { session: string }) {
  const [events, setEvents] = useState<Activity[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [cursors, setCursors] = useState(['']);
  const cursor = cursors[cursors.length - 1];
  const asOf = useRef<number>(undefined);

  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams({ session });
    if (cursor) params.set('cursor', cursor);
    if (asOf.current) params.set('asOf', String(asOf.current));
    request('events', params, { signal: abort.signal })
      .then((response) => response.json() as Promise<Page>)
      .then((result) => {
        if (abort.signal.aborted) return;
        asOf.current = result.asOf;
        setEvents(result.events);
        setNext(result.next);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) setError(errorMessage(cause));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [session, cursor]);

  return (
    <div className="analytics-journey">
      <p className="analytics-session-id">
        Session <code>{session}</code>
      </p>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading session activity…</p>}
      {!error && !loading && !events.length && <p>No retained events for this session.</p>}
      <ol>
        {events.map((event) => (
          <li key={event.id}>
            <time dateTime={new Date(event.timestamp).toISOString()}>
              {formatIst(event.timestamp)}
            </time>
            <span>
              {eventLabels[event.type]} · {readable(event.section)}
              {event.project ? ` · ${projectLabels[event.project]}` : ''}
              {event.seconds ? ` · ${duration(event.seconds)}` : ''}
            </span>
          </li>
        ))}
      </ol>
      {cursors.length > 1 && (
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setCursors(cursors.slice(0, -1));
          }}
        >
          Previous session events
        </button>
      )}
      {next && (
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setCursors([...cursors, next]);
          }}
        >
          Next session events
        </button>
      )}
    </div>
  );
}

function ActivityRow({ event }: { event: Activity }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <li className="analytics-activity-row">
      <details onToggle={(change) => setExpanded(change.currentTarget.open)}>
        <summary>
          <span className="analytics-activity-time">
            <time dateTime={new Date(event.timestamp).toISOString()}>
              {formatIst(event.timestamp)}
            </time>
            <small>{event.visitorType} visitor</small>
          </span>
          <span>
            <strong>{eventLabels[event.type]}</strong>
            <small>
              {readable(event.section)}
              {event.project ? ` · ${projectLabels[event.project]}` : ''}
            </small>
          </span>
          <span>
            {event.city ?? 'Unknown'}, {countryLabel(event.country)}
            <small>{event.region ?? 'Unknown'}</small>
          </span>
          <span>
            {event.device}
            <small>{event.browser ?? 'Unknown'}</small>
          </span>
          <span>
            {event.source}
            <small>
              Session <code title={event.session}>{event.session.slice(0, 8)}</code>
            </small>
          </span>
        </summary>
        {expanded && (
          <>
            <dl className="analytics-event-details">
              <div>
                <dt>Referrer</dt>
                <dd>{event.referrer ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>Operating system</dt>
                <dd>{event.os ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>Landing section</dt>
                <dd>{readable(event.landing)}</dd>
              </div>
              <div>
                <dt>UTM source</dt>
                <dd>{event.utmSource ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>UTM medium</dt>
                <dd>{event.utmMedium ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>UTM campaign</dt>
                <dd>{event.utmCampaign ?? 'Unknown'}</dd>
              </div>
            </dl>
            <SessionJourney session={event.session} />
          </>
        )}
      </details>
    </li>
  );
}

function Chart({
  title,
  chart,
  data,
}: {
  title: string;
  chart: keyof Summary['charts'];
  data: Point[];
}) {
  const chronological =
    chart === 'visitors' || chart === 'pageViews' || chart === 'resume' || chart === 'hourly';
  const max = Math.max(0, ...data.map(([, value]) => value));

  return (
    <section className="analytics-panel analytics-chart" aria-label={title}>
      <h3>{title}</h3>
      {max ? (
        <ol className={chronological ? 'analytics-chart-columns' : 'analytics-chart-rows'}>
          {data.map(([label, value], index) => {
            const name = chart === 'countries' ? countryLabel(label) : readable(label);
            const percent = `${(value * 100) / max}%`;
            return chronological ? (
              <li key={label} title={`${label} · ${number.format(value)}`}>
                <span className="analytics-sr">
                  {label}, {number.format(value)}
                </span>
                <span className="analytics-column" aria-hidden="true">
                  <i style={{ height: percent }} />
                </span>
                <small aria-hidden="true">
                  {[0, Math.floor(data.length / 2), data.length - 1].includes(index)
                    ? label.slice(-5)
                    : ''}
                </small>
              </li>
            ) : (
              <li key={label}>
                <span>
                  <span>{name}</span>
                  <strong>{number.format(value)}</strong>
                </span>
                <i aria-hidden="true">
                  <b style={{ width: percent }} />
                </i>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="analytics-muted">No activity in this range.</p>
      )}
    </section>
  );
}

export default function Dashboard() {
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [result, setResult] = useState<Result>();
  const summaryCache = useRef<{ key: string; summary: Summary }>(undefined);
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const [position, setPosition] = useState<PagePosition>({ page: 1 });
  const [pageSize, setPageSize] = useState<number>(defaultActivityPageSize);
  const [revision, setRevision] = useState(0);
  const [auto, setAuto] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const query = filtersQuery(filters).toString();
  const { page, asOf } = position;
  const summaryKey = JSON.stringify([query, revision]);
  const displayKey = JSON.stringify([query, pageSize, page]);
  const viewKey = JSON.stringify([summaryKey, displayKey, asOf]);
  const loading = result?.key !== viewKey && failure?.key !== viewKey;
  const summary = result?.query === query ? result.summary : undefined;
  const rows = result?.displayKey === displayKey ? result.page : undefined;
  const visiblePage = rows?.page ?? page;
  const update = (key: keyof Filters, value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));

  useEffect(() => {
    const abort = new AbortController();
    inFlight.current = true;
    const params = new URLSearchParams(query);
    const eventParams = new URLSearchParams(params);
    eventParams.set('page', String(page));
    eventParams.set('pageSize', String(pageSize));
    if (asOf !== undefined) eventParams.set('asOf', String(asOf));
    const init = { signal: abort.signal };

    const cached = summaryCache.current;
    const overview =
      cached?.key === summaryKey
        ? Promise.resolve(cached.summary)
        : request('summary', params, init).then((response) => response.json() as Promise<Summary>);

    Promise.all([
      overview,
      request('events', eventParams, init).then(
        (response) => response.json() as Promise<NumberedActivityPage>
      ),
    ])
      .then(([summary, page]) => {
        if (!abort.signal.aborted) {
          summaryCache.current = { key: summaryKey, summary };
          setResult({ key: viewKey, displayKey, query, summary, page });
          setFailure(undefined);
          inFlight.current = false;
        }
      })
      .catch((cause: unknown) => {
        if (!abort.signal.aborted) {
          abort.abort();
          inFlight.current = false;
          setFailure({ key: viewKey, message: errorMessage(cause) });
        }
      });
    return () => {
      abort.abort();
      inFlight.current = false;
    };
  }, [query, page, pageSize, asOf, summaryKey, displayKey, viewKey]);

  useEffect(() => {
    if (!auto || visiblePage !== 1) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || inFlight.current) return;
      setPosition({ page: 1 });
      setRevision((previous) => previous + 1);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [auto, visiblePage]);

  function refresh() {
    if (visiblePage === 1) setPosition({ page: 1 });
    setRevision((previous) => previous + 1);
  }

  function resetPage() {
    setPosition({ page: 1 });
    setRevision((previous) => previous + 1);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters(draft);
    resetPage();
  }

  function navigate(page: number) {
    if (rows && page !== rows.page) setPosition({ page, asOf: rows.asOf });
  }

  async function act(action: 'logout' | 'preference' | 'export') {
    setBusy(true);
    setActionMessage('');
    try {
      if (action === 'logout') {
        await post(action);
        location.replace(analyticsPath);
      } else if (action === 'preference') {
        await post(action, { excluded: !summary?.excluded });
        refresh();
      } else {
        const params = new URLSearchParams(query);
        const parts = ['\uFEFF'];
        let next: string | null;
        do {
          const response = await request('export', params);
          parts.push(await response.text());
          next = response.headers.get('x-analytics-next');
          if (next) {
            params.set('cursor', next);
            params.set('asOf', response.headers.get('x-analytics-as-of') ?? '');
          }
        } while (next);
        const url = URL.createObjectURL(new Blob(parts, { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `portfolio-analytics-${istDate(Date.now())}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setActionMessage('CSV export is ready.');
      }
    } catch (cause) {
      setActionMessage(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const countries = new Set(summary?.countries ?? []);
  if (draft.country) countries.add(draft.country);
  const options = <T extends string>(values: readonly T[]): [string, string][] => [
    ['', 'All'],
    ...values.map((value): [string, string] => [value, value]),
  ];

  return (
    <main className="analytics-dashboard">
      <div className="analytics-shell">
        <header className="analytics-header">
          <div>
            <a href="/" className="analytics-back">
              Portfolio
            </a>
            <h1>
              <img src={analyticsFavicon} width="40" height="40" alt="" /> Visitor analytics
            </h1>
            <p>Anonymous portfolio activity · Asia/Kolkata (IST)</p>
          </div>
          <div className="analytics-actions">
            <button type="button" onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" /> Refresh
            </button>
            <button type="button" disabled={busy || !summary} onClick={() => void act('export')}>
              <Download size={16} aria-hidden="true" /> Export CSV
            </button>
            <button type="button" disabled={busy} onClick={() => void act('logout')}>
              <LogOut size={16} aria-hidden="true" /> Sign out
            </button>
          </div>
        </header>

        <section
          className="analytics-panel analytics-status"
          aria-label="Tracking and refresh settings"
        >
          <div>
            <strong>
              <ShieldCheck size={18} aria-hidden="true" />{' '}
              {summary
                ? summary.trackingEnabled
                  ? 'Collection enabled'
                  : 'Collection disabled'
                : 'Tracking settings'}
            </strong>
            {summary && (
              <p>
                {summary.excluded
                  ? 'This browser is excluded after sign-out.'
                  : 'Signed-in visits from this browser are excluded.'}{' '}
                Retention {summary.retentionDays} days.
              </p>
            )}
          </div>
          <div className="analytics-status-actions">
            <button
              type="button"
              disabled={busy || !summary}
              onClick={() => void act('preference')}
            >
              {summary?.excluded ? 'Re-enable tracking for this browser' : 'Exclude this browser'}
            </button>
            <label className="analytics-toggle">
              <input
                type="checkbox"
                checked={auto}
                onChange={(event) => setAuto(event.currentTarget.checked)}
              />{' '}
              Auto-refresh (30s)
            </label>
          </div>
          {summary && (
            <small>
              <Clock3 size={14} aria-hidden="true" /> Updated {formatIst(summary.updatedAt)}
            </small>
          )}
          {actionMessage && <p role="status">{actionMessage}</p>}
        </section>

        <form
          className="analytics-panel analytics-filters"
          onSubmit={apply}
          aria-label="Analytics filters"
        >
          <SelectField
            label="Date range (IST)"
            value={draft.range}
            options={ranges}
            onChange={(value) => update('range', value)}
          />
          {draft.range === 'custom' && (
            <>
              <label>
                From{' '}
                <input
                  type="date"
                  required
                  value={draft.from}
                  max={draft.to || undefined}
                  onChange={(event) => update('from', event.currentTarget.value)}
                />
              </label>
              <label>
                Through{' '}
                <input
                  type="date"
                  required
                  value={draft.to}
                  min={draft.from || undefined}
                  onChange={(event) => update('to', event.currentTarget.value)}
                />
              </label>
            </>
          )}
          <SelectField
            label="Country"
            value={draft.country}
            options={[
              ['', 'All'],
              ...[...countries].map((code): [string, string] => [code, countryLabel(code)]),
            ]}
            onChange={(value) => update('country', value)}
          />
          <SelectField
            label="Device"
            value={draft.device}
            options={options(deviceTypes)}
            onChange={(value) => update('device', value)}
          />
          <SelectField
            label="Traffic source"
            value={draft.source}
            options={options(trafficSources)}
            onChange={(value) => update('source', value)}
          />
          <SelectField
            label="Event type"
            value={draft.type}
            options={[['', 'All'], ...(Object.entries(eventLabels) as [EventType, string][])]}
            onChange={(value) => update('type', value)}
          />
          <SelectField
            label="Visitor type"
            value={draft.visitorType}
            options={options(visitorTypes)}
            onChange={(value) => update('visitorType', value)}
          />
          <label>
            Search activity{' '}
            <input
              type="search"
              value={draft.q}
              maxLength={80}
              onChange={(event) => update('q', event.currentTarget.value)}
            />
          </label>
          <div className="analytics-filter-buttons">
            <button className="analytics-primary" type="submit">
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(initialFilters);
                setFilters(initialFilters);
                resetPage();
              }}
            >
              Reset
            </button>
          </div>
        </form>

        <section
          className="analytics-panel analytics-timeline"
          aria-labelledby="analytics-timeline-heading"
        >
          <div className="analytics-section-heading">
            <h2 id="analytics-timeline-heading">Visitor activity</h2>
            <SelectField
              label="Rows per page"
              value={String(pageSize)}
              options={activityPageSizes.map((size) => [String(size), String(size)])}
              onChange={(value) => {
                setPageSize(Number(value));
                setPosition({ page: 1 });
              }}
            />
          </div>
          {loading && (
            <p className={rows ? 'analytics-sr' : 'analytics-state'} role="status">
              {rows ? 'Refreshing activity…' : 'Loading activity…'}
            </p>
          )}
          {failure?.key === viewKey && (
            <p className="analytics-state" role="alert">
              {failure.message}
            </p>
          )}
          {rows && !rows.events.length && (
            <p className="analytics-state">No activity matches these filters.</p>
          )}
          {rows && rows.events.length > 0 && (
            <>
              <div className="analytics-table-head" aria-hidden="true">
                <span>Received at</span>
                <span>Event &amp; section</span>
                <span>Approx. location</span>
                <span>Device &amp; browser</span>
                <span>Source &amp; session</span>
              </div>
              <ol className="analytics-activities">
                {rows.events.map((event) => (
                  <ActivityRow event={event} key={event.id} />
                ))}
              </ol>
            </>
          )}
          {rows && (
            <nav className="analytics-pagination" aria-label="Activity pages">
              <span aria-live="polite">
                {rows.totalRecords > 0
                  ? `Showing ${number.format((rows.page - 1) * rows.pageSize + 1)}–${number.format((rows.page - 1) * rows.pageSize + rows.events.length)} of ${number.format(rows.totalRecords)} records`
                  : 'Showing 0 of 0 records'}
              </span>
              <div className="analytics-page-buttons">
                <button
                  type="button"
                  disabled={loading || !rows.hasPreviousPage}
                  onClick={() => navigate(1)}
                >
                  First
                </button>
                <button
                  type="button"
                  disabled={loading || !rows.hasPreviousPage}
                  onClick={() => navigate(rows.page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {rows.totalPages === 0 ? 0 : rows.page} of {rows.totalPages}
                </span>
                <button
                  type="button"
                  disabled={loading || !rows.hasNextPage}
                  onClick={() => navigate(rows.page + 1)}
                >
                  Next
                </button>
                <button
                  type="button"
                  disabled={loading || !rows.hasNextPage}
                  onClick={() => navigate(rows.totalPages)}
                >
                  Last
                </button>
              </div>
            </nav>
          )}
        </section>

        {summary && (
          <>
            <section className="analytics-overview" aria-labelledby="analytics-overview-heading">
              <h2 id="analytics-overview-heading">Overview</h2>
              <dl className="analytics-metrics">
                {cards.map(([key, label]) => (
                  <div className="analytics-panel" key={key}>
                    <dt>{label}</dt>
                    <dd>
                      {key === 'averageEngagementSeconds'
                        ? duration(summary.counts[key])
                        : number.format(summary.counts[key])}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="analytics-charts-heading">
              <h2 id="analytics-charts-heading">Traffic and engagement</h2>
              <div className="analytics-grid">
                {chartNames.map(([key, title]) => (
                  <Chart key={key} chart={key} title={title} data={summary.charts[key]} />
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
