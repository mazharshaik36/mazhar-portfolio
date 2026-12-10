import {
  Activity,
  CheckCircle2,
  Clock3,
  Gauge,
  Layers,
  Radio,
  ShieldCheck,
  Siren,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { serviceNames } from '../../../shared/observability';
import type {
  DependencyStats,
  DeploymentReport,
  HealthReport,
  Objective,
  PeriodStats,
  Status,
  UsageReport,
} from '../../../shared/observability';
import { num, percent } from '../client';
import { Panel, StateMessage } from '../ui';
import { RankChart } from '../Charts';
import { millis, stamp } from './format';

const fraction = (value: number | null) => (value === null ? 'Unknown' : percent(value));
const statusClass = (status: Status) =>
  'health-status ' +
  (status === 'Operational'
    ? 'health-ok'
    : status === 'Degraded'
      ? 'health-warn'
      : status === 'Unavailable'
        ? 'health-bad'
        : 'health-neutral');
const number = (value: number) => num.format(value);
const ratio = (value: number, count: number) => (count ? percent(value / count) : 'Unknown');

function Definition({ id, text }: { id: string; text: string }) {
  return (
    <span className="intelligence-definition" tabIndex={0} aria-describedby={id}>
      <span aria-hidden="true">ⓘ</span>
      <span role="tooltip" id={id}>
        {text}
      </span>
    </span>
  );
}

function Kpis({ data }: { data: HealthReport }) {
  const { metrics, previous } = data;
  const kpis = [
    [
      'Observed availability',
      fraction(metrics.availability),
      ShieldCheck,
      'Success among eligible application requests. Expected client errors and cancelled requests are excluded.',
    ],
    [
      'Total API requests',
      number(metrics.duration.count),
      Activity,
      'Requests recorded by the instrumented application routes.',
    ],
    [
      'Request rate',
      metrics.rpm.toFixed(2) + ' / min',
      TrendingUp,
      'Observed requests divided by the elapsed selected period.',
    ],
    [
      'Successful requests',
      number(metrics.success),
      CheckCircle2,
      'Completed application requests without a recorded failure or fallback.',
    ],
    [
      'Server error rate',
      ratio(metrics.server, metrics.duration.count),
      Siren,
      'Share of recorded requests with an HTTP 5xx response.',
    ],
    [
      'API p50 latency',
      millis(metrics.duration.p50),
      Gauge,
      'Approximate median from merged request latency buckets, with at least five samples.',
    ],
    [
      'API p95 latency',
      millis(metrics.duration.p95),
      Timer,
      'Approximate 95th percentile from merged buckets, with at least 20 samples.',
    ],
    [
      'API p99 latency',
      millis(metrics.duration.p99),
      Clock3,
      'Approximate 99th percentile from merged buckets, with at least 100 samples.',
    ],
    [
      'Active incidents',
      number(data.incidents),
      Siren,
      'Detected incidents awaiting recovery or manual resolution.',
    ],
    [
      'Healthy services',
      number(data.services.filter((item) => item.status === 'Operational').length),
      Layers,
      'Services with recent successful observations.',
    ],
  ] as const;
  return (
    <section aria-label="Operational KPIs" className="health-kpis">
      {kpis.map(([label, value, Icon, definition], index) => (
        <article className="analytics-panel intelligence-kpi" key={label}>
          <div>
            <span className="intelligence-kpi-icon">
              <Icon size={17} aria-hidden="true" />
            </span>
            <Definition id={'health-kpi-' + index} text={definition} />
          </div>
          <h2>{label}</h2>
          <strong>{value}</strong>
          {previous && index === 1 ? (
            <small>{number(previous.duration.count)} in the previous period</small>
          ) : null}
        </article>
      ))}
    </section>
  );
}

function Availability({ data }: { data: HealthReport }) {
  return (
    <Panel
      title="External check coverage"
      subtitle="Availability estimates from observed checks. Grey areas represent missing intervals."
    >
      {!data.monitoring && <StateMessage empty="External monitor is not configured." />}
      {data.checks.map(({ service, totals, timeline, lastSuccess }) => (
        <section key={service} className="health-coverage">
          <h3>{serviceNames[service]}</h3>
          <p>
            <strong>
              {totals.success + totals.failed >= 12 && totals.missing <= totals.expected * 0.2
                ? fraction(totals.availability)
                : 'Insufficient check coverage'}
            </strong>{' '}
            · {totals.success} successful · {totals.failed} failed · {totals.missing} missing
          </p>
          <p className="analytics-muted">
            Coverage {ratio(totals.success + totals.failed, totals.expected)} · Last successful
            check {stamp(lastSuccess)}
          </p>
          <div className="health-timeline" aria-hidden="true">
            {timeline.map(({ at, success, failed, expected, missing }) => (
              <i
                key={at}
                className={
                  failed ? 'health-bad' : missing || !success ? 'health-neutral' : 'health-ok'
                }
                title={stamp(at) + ' · ' + success + '/' + expected + ' successful'}
              />
            ))}
          </div>
          <details className="intelligence-data-details">
            <summary>View check intervals</summary>
            <table className="intelligence-table">
              <thead>
                <tr>
                  <th scope="col">Start (IST)</th>
                  <th scope="col">Passed</th>
                  <th scope="col">Failed</th>
                  <th scope="col">Missing</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((item) => (
                  <tr key={item.at}>
                    <th scope="row">{stamp(item.at)}</th>
                    <td>{item.success}</td>
                    <td>{item.failed}</td>
                    <td>{item.missing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      ))}
    </Panel>
  );
}

function Objectives({ data }: { data: HealthReport }) {
  const names = [
    'Frontend check availability',
    'Eligible API success',
    'Non-AI API p95',
    'AI API p95',
  ];
  function value(objective: Objective, value: number | null) {
    return objective.unit === 'ms' ? millis(value) : fraction(value);
  }
  return (
    <Panel
      title="Service level objectives"
      subtitle="Provisional targets for this monitoring period. Check and request budgets use separate units."
    >
      <table className="intelligence-table intelligence-responsive-table">
        <thead>
          <tr>
            <th scope="col">Objective</th>
            <th scope="col">Target</th>
            <th scope="col">Observed</th>
            <th scope="col">Samples</th>
            <th scope="col">Budget consumed</th>
          </tr>
        </thead>
        <tbody>
          {Object.values(data.objectives).map((objective, index) => (
            <tr key={names[index]}>
              <th scope="row">{names[index]}</th>
              <td data-label="Target">{value(objective, objective.target)}</td>
              <td data-label="Observed">
                {objective.observed === null
                  ? 'Insufficient data'
                  : value(objective, objective.observed)}
              </td>
              <td data-label="Samples">{number(objective.sample)}</td>
              <td data-label="Budget consumed">
                {objective.budget !== null && objective.used !== null
                  ? objective.used + ' of ' + objective.budget.toFixed(2) + ' ' + objective.unit
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function ServiceTable({ data }: { data: HealthReport }) {
  return (
    <Panel
      title="Monitored services"
      subtitle="State is based on recent application operations or external checks."
    >
      <table className="intelligence-table intelligence-responsive-table">
        <thead>
          <tr>
            <th scope="col">Service</th>
            <th scope="col">State</th>
            <th scope="col">Latest latency</th>
            <th scope="col">Last success</th>
            <th scope="col">Last failure</th>
            <th scope="col">Streak</th>
            <th scope="col">Freshness</th>
          </tr>
        </thead>
        <tbody>
          {data.services.map(({ service, status, observation, incidentId }) => (
            <tr key={service}>
              <th scope="row">
                {serviceNames[service]}
                {incidentId && (
                  <a
                    className="intelligence-link health-incident-link"
                    href="#system-health/incidents"
                  >
                    Active incident
                  </a>
                )}
              </th>
              <td data-label="State">
                <span className={statusClass(status)}>{status}</span>
              </td>
              <td data-label="Latest latency">
                {observation ? millis(observation.latency) : 'Unknown'}
              </td>
              <td data-label="Last success">{stamp(observation?.successAt)}</td>
              <td data-label="Last failure">{stamp(observation?.failureAt)}</td>
              <td data-label="Failure streak">{observation?.fails ?? '—'}</td>
              <td data-label="Observed">{stamp(observation?.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function OverviewMetrics({ data }: { data: HealthReport }) {
  return (
    <>
      <div className="analytics-panel health-summary">
        <Radio size={19} aria-hidden="true" />
        <strong>System status</strong>
        <span className={statusClass(data.status)}>{data.status}</span>
        <span className="analytics-muted">
          Monitoring period {stamp(data.start)} to {stamp(data.end)}
        </span>
      </div>
      <Kpis data={data} />
      <ServiceTable data={data} />
      <Availability data={data} />
      <Objectives data={data} />
    </>
  );
}

export function DependencyTable({ rows }: { rows: DependencyStats[] }) {
  return (
    <Panel
      title="Dependency operations"
      subtitle="Calls are grouped by endpoint. Gemini models and token totals appear when reported."
    >
      {!rows.length ? (
        <StateMessage empty="No dependency operations observed in this period." />
      ) : (
        <table className="intelligence-table intelligence-responsive-table">
          <thead>
            <tr>
              <th scope="col">Dependency and operation</th>
              <th scope="col">Surface</th>
              <th scope="col">Observed</th>
              <th scope="col">Average / p95</th>
              <th scope="col">Failures</th>
              <th scope="col">Cache</th>
              <th scope="col">Tokens in / out</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={[row.service, row.endpoint, row.operation, row.model].join('-')}>
                <th scope="row">
                  {serviceNames[row.service]} · {row.operation}
                  {row.model && <small>{row.model}</small>}
                </th>
                <td data-label="Surface">{serviceNames[row.endpoint]}</td>
                <td data-label="Observed">
                  {row.duration.count} · {row.success} successful
                </td>
                <td data-label="Average / p95">
                  {row.operation === 'cache-lookup'
                    ? '—'
                    : millis(row.duration.average) + ' / ' + millis(row.duration.p95)}
                </td>
                <td data-label="Failures">
                  {row.failures} · {row.quota} quota · {row.timeout} timeout · {row.network} network
                </td>
                <td data-label="Cache">
                  {row.hits + row.misses
                    ? row.hits +
                      ' hit · ' +
                      row.misses +
                      ' miss · ' +
                      percent(row.hits / (row.hits + row.misses))
                    : '—'}
                </td>
                <td data-label="Tokens">
                  {row.inputTokens ?? 'Unknown'} / {row.outputTokens ?? 'Unknown'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function TrendGraphic({
  label,
  points,
  ticks,
  unit,
}: {
  label: string;
  points: { name: string; values: (number | null)[] }[];
  ticks: string[];
  unit: 'ms' | '%' | 'requests';
}) {
  const count = points[0]?.values.length ?? 0;
  if (!points.some((series) => series.values.some((value) => value !== null)))
    return <StateMessage empty={'Insufficient samples for ' + label.toLowerCase() + '.'} />;
  const maximum = Math.max(1, ...points.flatMap(({ values }) => values.map((value) => value ?? 0)));
  const y = (value: number) => 86 - (value / maximum) * 76;
  const x = (index: number) => 5 + (count > 1 ? (index * 290) / (count - 1) : 145);
  return (
    <figure className="health-trend">
      <figcaption>
        <strong>{label}</strong>
        <span>
          Scale up to {Math.round(maximum)} {unit}
        </span>
      </figcaption>
      <svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden="true">
        {[10, 29, 48, 67, 86].map((offset) => (
          <path key={offset} className="health-trend-grid" d={'M 5 ' + offset + ' H 295'} />
        ))}
        {points.map(({ name, values }, series) => {
          let active = false;
          const path = values
            .map((value, index) => {
              const prefix = active ? 'L' : 'M';
              active = value !== null;
              return value === null ? '' : prefix + ' ' + x(index) + ' ' + y(value);
            })
            .join(' ');
          return (
            <g key={name} className={'health-series health-series-' + series}>
              <path d={path} vectorEffect="non-scaling-stroke" />
              {values.map((value, index) =>
                value !== null && (values[index - 1] == null || values[index + 1] == null) ? (
                  <circle key={index} cx={x(index)} cy={y(value)} r="1.5" />
                ) : null
              )}
            </g>
          );
        })}
      </svg>
      {!!ticks.length && (
        <div className="health-trend-ticks">
          <span>{ticks[0]}</span>
          <span>{ticks.at(-1)}</span>
        </div>
      )}
      <ul className="intelligence-legend">
        {points.map(({ name }, index) => (
          <li className={'health-series health-series-' + index} key={name}>
            <i /> {name}
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function PerformanceMetrics({ data }: { data: HealthReport }) {
  const { metrics } = data;
  const formatAxis = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: '2-digit',
    ...(data.end - data.start <= 86_400_000 ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
  const ticks = data.trend.map(({ at }) => formatAxis.format(at));
  return (
    <>
      <Panel
        title="API request summary"
        subtitle="Percentiles are estimated from merged histograms. p50, p95, and p99 require 5, 20, and 100 samples."
      >
        <dl className="intelligence-details">
          <div>
            <dt>Requests</dt>
            <dd>{number(metrics.duration.count)}</dd>
          </div>
          <div>
            <dt>Requests / min</dt>
            <dd>{metrics.rpm.toFixed(2)}</dd>
          </div>
          <div>
            <dt>Requests / second</dt>
            <dd>{metrics.rps.toFixed(3)}</dd>
          </div>
          <div>
            <dt>Successful requests</dt>
            <dd>{ratio(metrics.success, metrics.duration.count)}</dd>
          </div>
          <div>
            <dt>Client errors</dt>
            <dd>{ratio(metrics.client, metrics.duration.count)}</dd>
          </div>
          <div>
            <dt>Server errors</dt>
            <dd>{ratio(metrics.server, metrics.duration.count)}</dd>
          </div>
          <div>
            <dt>Average latency</dt>
            <dd>{millis(metrics.duration.average)}</dd>
          </div>
          <div>
            <dt>Minimum latency</dt>
            <dd>{millis(metrics.duration.min)}</dd>
          </div>
          <div>
            <dt>Maximum latency</dt>
            <dd>{millis(metrics.duration.max)}</dd>
          </div>
        </dl>
      </Panel>
      <div className="intelligence-two-columns">
        <Panel title="Request volume over time" subtitle="Bucket starts in IST.">
          {metrics.duration.count ? (
            <TrendGraphic
              label="Requests per bucket"
              unit="requests"
              ticks={ticks}
              points={[
                { name: 'Requests', values: data.trend.map(({ value }) => value.duration.count) },
              ]}
            />
          ) : (
            <StateMessage empty="No requests recorded in the selected period." />
          )}
        </Panel>
        <RankChart
          title="HTTP status distribution"
          data={data.statuses.map(([status, count]) => [String(status), count])}
          showPercent
        />
      </div>
      <Panel
        title="Latency and error trends"
        subtitle="Gaps indicate insufficient samples. Bucket starts are shown in IST."
      >
        <div className="intelligence-two-columns">
          <TrendGraphic
            label="Estimated latency percentiles"
            unit="ms"
            ticks={ticks}
            points={(['p50', 'p95', 'p99'] as const).map((name) => ({
              name,
              values: data.trend.map(({ value }) => value.duration[name]),
            }))}
          />
          <TrendGraphic
            label="Server error rate"
            unit="%"
            ticks={ticks}
            points={[
              {
                name: 'HTTP 5xx',
                values: data.trend.map(({ value }) =>
                  value.duration.count ? (100 * value.server) / value.duration.count : null
                ),
              },
            ]}
          />
        </div>
        <details className="intelligence-data-details">
          <summary>View hourly or daily values</summary>
          <table className="intelligence-table intelligence-responsive-table">
            <thead>
              <tr>
                <th scope="col">Bucket (IST)</th>
                <th scope="col">Requests</th>
                <th scope="col">p50</th>
                <th scope="col">p95</th>
                <th scope="col">p99</th>
                <th scope="col">HTTP 5xx</th>
              </tr>
            </thead>
            <tbody>
              {data.trend.map(({ at, value }) => (
                <tr key={at}>
                  <th scope="row">{stamp(at)}</th>
                  <td data-label="Requests">{value.duration.count}</td>
                  <td data-label="p50">{millis(value.duration.p50)}</td>
                  <td data-label="p95">{millis(value.duration.p95)}</td>
                  <td data-label="p99">{millis(value.duration.p99)}</td>
                  <td data-label="HTTP 5xx">{ratio(value.server, value.duration.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Panel>
      <Panel
        title="Endpoint performance"
        subtitle="Slowest available p95 first, then request volume."
      >
        <table className="intelligence-table intelligence-responsive-table">
          <thead>
            <tr>
              <th scope="col">Endpoint</th>
              <th scope="col">Requests</th>
              <th scope="col">Average</th>
              <th scope="col">p95</th>
              <th scope="col">Server errors</th>
            </tr>
          </thead>
          <tbody>
            {[...data.endpoints]
              .sort(
                (a, b) =>
                  (b.metrics.duration.p95 ?? -1) - (a.metrics.duration.p95 ?? -1) ||
                  b.metrics.duration.count - a.metrics.duration.count
              )
              .map(({ endpoint, metrics }) => (
                <tr key={endpoint}>
                  <th scope="row">{serviceNames[endpoint]}</th>
                  <td data-label="Requests">{metrics.duration.count}</td>
                  <td data-label="Average">{millis(metrics.duration.average)}</td>
                  <td data-label="p95">{millis(metrics.duration.p95)}</td>
                  <td data-label="Errors">
                    {metrics.server} · {ratio(metrics.server, metrics.duration.count)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Panel>
      <RankChart
        title="Endpoints by server errors"
        data={[...data.endpoints]
          .sort((a, b) => b.metrics.server - a.metrics.server)
          .map(({ endpoint, metrics }) => [serviceNames[endpoint], metrics.server])}
      />
      <DependencyTable rows={data.dependencies} />
    </>
  );
}

export function Deployments({ data }: { data: DeploymentReport }) {
  const rows = data.records;
  const impact = data.impact;
  const entry = data.current;
  const display = (value: PeriodStats) =>
    number(value.duration.count) +
    ' requests · ' +
    ratio(value.server, value.duration.count) +
    ' HTTP 5xx · ' +
    millis(value.duration.p95) +
    ' p95';
  return (
    <>
      <Panel
        title="Current deployment"
        subtitle="Metadata recorded from Vercel’s production runtime."
      >
        {entry ? (
          <dl className="intelligence-details">
            <div>
              <dt>Version</dt>
              <dd>{entry.id}</dd>
            </div>
            <div>
              <dt>Commit</dt>
              <dd>{entry.commit ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt>Branch</dt>
              <dd>{entry.branch ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt>Environment</dt>
              <dd>{entry.environment ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt>First observed</dt>
              <dd>{stamp(entry.firstObservedAt)}</dd>
            </div>
            <div>
              <dt>Provider deployment status and creation time</dt>
              <dd>Unavailable from runtime metadata</dd>
            </div>
          </dl>
        ) : (
          <StateMessage empty="No current deployment observation has been recorded." />
        )}
      </Panel>
      <Panel
        title="Before and after deployment"
        subtitle="Equal complete-hour windows around the first observation."
      >
        {impact ? (
          <dl className="intelligence-details">
            <div>
              <dt>Before · {impact.windowHours}h</dt>
              <dd>{display(impact.before)}</dd>
            </div>
            <div>
              <dt>After · {impact.windowHours}h</dt>
              <dd>{display(impact.after)}</dd>
            </div>
            <div>
              <dt>Dependency failures</dt>
              <dd>{impact.dependencyFailures.join(' → ')}</dd>
            </div>
            <div>
              <dt>AI failures</dt>
              <dd>{impact.aiFailures.join(' → ')}</dd>
            </div>
          </dl>
        ) : (
          <StateMessage empty="Insufficient completed hours for a matched comparison." />
        )}
      </Panel>
      <Panel title="Recently observed deployments">
        {rows.length ? (
          <ul className="health-list">
            {rows.map((row) => (
              <li key={row.id}>
                <strong>{row.commit?.slice(0, 12) ?? row.id}</strong>
                <span>
                  {row.branch ?? 'Unknown branch'} · {stamp(row.firstObservedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <StateMessage empty="No deployment history observed." />
        )}
      </Panel>
    </>
  );
}

export function Resources({ data }: { data: UsageReport }) {
  return (
    <div className="intelligence-stack">
      <div className="intelligence-two-columns">
        <Panel
          title="Application-observed usage"
          subtitle="Recorded operations during the selected period."
        >
          <dl className="intelligence-details">
            <div>
              <dt>Vercel API requests</dt>
              <dd>{number(data.requests)}</dd>
            </div>
            <div>
              <dt>Redis calls and batches</dt>
              <dd>{number(data.redis)}</dd>
            </div>
            <div>
              <dt>Gemini calls</dt>
              <dd>{number(data.gemini)}</dd>
            </div>
            <div>
              <dt>Gemini input tokens</dt>
              <dd>{data.tokensIn === null ? 'Unknown' : number(data.tokensIn)}</dd>
            </div>
            <div>
              <dt>Gemini output tokens</dt>
              <dd>{data.tokensOut === null ? 'Unknown' : number(data.tokensOut)}</dd>
            </div>
            <div>
              <dt>External checks</dt>
              <dd>{number(data.checks)}</dd>
            </div>
          </dl>
        </Panel>
        <Panel title="Storage and provider usage">
          <dl className="intelligence-details">
            <div>
              <dt>Observability metric buckets</dt>
              <dd>{number(data.metricsBuckets)}</dd>
            </div>
            <div>
              <dt>Retained trace samples in range</dt>
              <dd>{number(data.traceRecords)}</dd>
            </div>
            <div>
              <dt>Trace retention</dt>
              <dd>{data.traceDays} days, up to 80 each UTC day</dd>
            </div>
            <div>
              <dt>Metric retention</dt>
              <dd>{data.metricDays} days</dd>
            </div>
            <div>
              <dt>Redis and visitor analytics storage bytes</dt>
              <dd>Provider data unavailable</dd>
            </div>
            <div>
              <dt>Account usage, quotas and costs</dt>
              <dd>Provider data unavailable</dd>
            </div>
          </dl>
        </Panel>
      </div>
      {data.scheduler && (
        <Panel title="Monitor coverage">
          <dl className="intelligence-details">
            <div>
              <dt>Recurring scheduler</dt>
              <dd>
                {data.scheduler.provider === 'github' ? 'GitHub Actions' : 'Cloudflare Workers'} ·{' '}
                {data.scheduler.configuration}
              </dd>
            </div>
            <div>
              <dt>Expected cadence</dt>
              <dd>{data.scheduler.cadenceMinutes} minutes</dd>
            </div>
            <div>
              <dt>Observation freshness</dt>
              <dd>{data.scheduler.freshness}</dd>
            </div>
            <div>
              <dt>Incomplete recent slots</dt>
              <dd>
                {data.scheduler.missingSlots} of {data.scheduler.expectedSlots}
              </dd>
            </div>
            <div>
              <dt>Last unattended report</dt>
              <dd>
                {data.scheduler.scheduled
                  ? stamp(data.scheduler.scheduled.evaluatedAt) +
                    (data.scheduler.scheduled.healthy ? ' · probes passed' : ' · probe failure')
                  : 'Unverified'}
              </dd>
            </div>
            <div>
              <dt>Last successful manual report</dt>
              <dd>
                {data.scheduler.manual ? stamp(data.scheduler.manual.evaluatedAt) : 'Unknown'}
              </dd>
            </div>
            <div>
              <dt>Last successful observation</dt>
              <dd>
                {data.scheduler.lastSuccess === null
                  ? 'Unknown'
                  : stamp(data.scheduler.lastSuccess)}
              </dd>
            </div>
            <div>
              <dt>Last recorded incident evaluation</dt>
              <dd>
                {data.scheduler.evaluatedAt === null
                  ? 'Unknown'
                  : stamp(data.scheduler.evaluatedAt)}
              </dd>
            </div>
            <div>
              <dt>Last Career notification processing</dt>
              <dd>{stamp(data.careerProcessingAt)}</dd>
            </div>
          </dl>
          {data.scheduler.scheduled?.id && (
            <p className="analytics-muted">Runner execution {data.scheduler.scheduled.id}</p>
          )}
        </Panel>
      )}
      {data.budget && (
        <Panel
          title="Resource Budget"
          subtitle={'Application snapshot · ' + stamp(data.updatedAt)}
          className="intelligence-table-panel"
        >
          <table className="intelligence-table intelligence-responsive-table health-table">
            <thead>
              <tr>
                <th scope="col">Resource</th>
                <th scope="col">Measurement</th>
                <th scope="col">Usage</th>
                <th scope="col">Allowance</th>
                <th scope="col">Budget status</th>
              </tr>
            </thead>
            <tbody>
              {data.budget.map((row) => (
                <tr key={row.resource}>
                  <th scope="row">
                    {row.resource}
                    <small>{row.note}</small>
                  </th>
                  <td data-label="Measurement">{row.type}</td>
                  <td data-label="Usage">{row.usage}</td>
                  <td data-label="Allowance">{row.allowance}</td>
                  <td data-label="Budget status">
                    {row.status ?? 'Unknown'}
                    {row.remaining !== undefined && <small>{row.remaining} remaining</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
