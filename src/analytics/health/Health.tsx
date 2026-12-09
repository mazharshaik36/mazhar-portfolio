import { useState } from 'react';
import {
  endpoints,
  errorNames,
  healthTabs,
  methods,
  serviceNames,
} from '../../../shared/observability';
import type {
  DeploymentReport,
  HealthReport,
  HealthTab,
  UsageReport,
} from '../../../shared/observability';
import { useReport } from '../client';
import type { SectionProps } from '../client';
import { Panel, SelectField, StateMessage } from '../ui';
import { Alerting, Errors, Incidents, Traces } from './Explorer';
import {
  DependencyTable,
  Deployments,
  OverviewMetrics,
  PerformanceMetrics,
  Resources,
} from './Metrics';
import './health.css';

const initial = {
  endpoint: '',
  method: '',
  status: '',
  category: '',
  search: '',
  sort: 'recent',
  state: '',
};
const categories: [string, string][] = Object.entries(errorNames);
const all: [string, string] = ['', 'All'];
const metricPeriods = [
  ['1', 'Last 24 hours'],
  ['7', 'Last 7 days'],
  ['30', 'Last 30 days'],
] as const;

function Metrics({ tab, query, props }: { tab: HealthTab; query: string; props: SectionProps }) {
  const { data, loading, error } = useReport<HealthReport | DeploymentReport | UsageReport>(
    'health',
    props,
    props.preferences.auto,
    query
  );
  if (!data) return <StateMessage loading={loading} error={error} />;
  if (tab === 'deployments') return <Deployments data={data as DeploymentReport} />;
  if (tab === 'resources') return <Resources data={data as UsageReport} />;
  const report = data as HealthReport;
  if (tab === 'overview') return <OverviewMetrics data={report} />;
  if (tab === 'dependencies')
    return (
      <>
        <DependencyTable rows={report.dependencies} />
        <Panel
          title="AI fallback usage"
          subtitle="Observed application fallbacks in the selected period."
        >
          <dl className="intelligence-details">
            {report.endpoints
              .filter(({ endpoint }) => endpoint === 'portfolio-ai' || endpoint === 'ai-insights')
              .map(({ endpoint, metrics }) => (
                <div key={endpoint}>
                  <dt>{serviceNames[endpoint]}</dt>
                  <dd>
                    {metrics.fallback} of {metrics.duration.count} recorded requests
                  </dd>
                </div>
              ))}
          </dl>
        </Panel>
      </>
    );
  return <PerformanceMetrics data={report} />;
}

export default function Health(props: SectionProps & { tab: HealthTab }) {
  const { tab } = props;
  const [days, setDays] = useState('1');
  const [incidentDays, setIncidentDays] = useState('1');
  return (
    <div className="intelligence-stack health-workspace">
      <nav className="intelligence-subnav" aria-label="System Health sections">
        {healthTabs.map(([id, name]) => (
          <a key={id} href={'#system-health/' + id} aria-current={tab === id ? 'page' : undefined}>
            {name}
          </a>
        ))}
      </nav>
      <HealthContent
        key={tab}
        tab={tab}
        days={tab === 'incidents' ? incidentDays : days}
        setDays={tab === 'incidents' ? setIncidentDays : setDays}
        props={props}
      />
    </div>
  );
}

function HealthContent({
  tab,
  days,
  setDays,
  props,
}: {
  tab: HealthTab;
  days: string;
  setDays: (days: string) => void;
  props: SectionProps;
}) {
  const [draft, setDraft] = useState(initial);
  const [filter, setFilter] = useState(initial);
  const [version, setVersion] = useState(0);
  const update = (values: Partial<typeof initial>) =>
    setDraft((current) => ({ ...current, ...values }));
  const scoped = tab === 'performance' || tab === 'traces' || tab === 'errors';
  const list = tab === 'traces' || tab === 'errors';
  const report = tab === 'overview' || tab === 'performance' || tab === 'dependencies';
  const params = new URLSearchParams({ days, view: report ? 'report' : tab });
  if (scoped || tab === 'incidents') {
    for (const [key, value] of Object.entries(filter)) if (value) params.set(key, value);
  }
  const query = params.toString();
  const dataProps = { query, props, version };
  return (
    <>
      {tab !== 'alerting' && tab !== 'deployments' && (
        <form
          className={
            scoped || tab === 'incidents'
              ? 'analytics-panel analytics-filters'
              : 'analytics-panel intelligence-inline-filters'
          }
          aria-label="System Health filters"
          onSubmit={(event) => {
            event.preventDefault();
            setFilter(draft);
            setVersion((value) => value + 1);
          }}
        >
          <SelectField
            label="Monitoring period"
            value={days}
            options={
              tab === 'incidents' ? [...metricPeriods, ['90', 'Last 90 days']] : [...metricPeriods]
            }
            onChange={setDays}
          />
          {scoped && (
            <>
              <SelectField
                label="Endpoint"
                value={draft.endpoint}
                options={[all, ...endpoints.map((value) => [value, serviceNames[value]] as const)]}
                onChange={(endpoint) => update({ endpoint })}
              />
              {tab !== 'errors' && (
                <SelectField
                  label="HTTP method"
                  value={draft.method}
                  options={[all, ...methods.map((value) => [value, value] as const)]}
                  onChange={(method) => update({ method })}
                />
              )}
              {tab !== 'errors' && (
                <SelectField
                  label="Status category"
                  value={draft.status}
                  options={[all, ['2', '2xx'], ['3', '3xx'], ['4', '4xx'], ['5', '5xx']]}
                  onChange={(status) => update({ status })}
                />
              )}
              <SelectField
                label="Error category"
                value={draft.category}
                options={[all, ...categories]}
                onChange={(category) => update({ category })}
              />
            </>
          )}
          {list && (
            <label className="intelligence-field">
              <span>{tab === 'traces' ? 'Search traces' : 'Search errors'}</span>
              <input
                type="search"
                value={draft.search}
                maxLength={50}
                onChange={(event) => update({ search: event.currentTarget.value })}
              />
            </label>
          )}
          {(tab === 'errors' || tab === 'incidents') && (
            <SelectField
              label="State"
              value={draft.state}
              options={[
                all,
                ['open', 'Open'],
                ['acknowledged', 'Acknowledged'],
                ...(tab === 'incidents' ? [['recovered', 'Recovered'] as const] : []),
                ['resolved', 'Resolved'],
              ]}
              onChange={(state) => update({ state })}
            />
          )}
          {tab === 'errors' && (
            <SelectField
              label="Sort errors"
              value={draft.sort}
              options={[
                ['recent', 'Recently observed'],
                ['frequency', 'Most frequent'],
              ]}
              onChange={(sort) => update({ sort })}
            />
          )}
          {(scoped || tab === 'incidents') && (
            <div className="analytics-filter-buttons">
              <button type="submit" className="analytics-primary">
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(initial);
                  setFilter(initial);
                  setVersion((value) => value + 1);
                }}
              >
                Reset
              </button>
            </div>
          )}
        </form>
      )}
      {tab === 'traces' ? (
        <Traces {...dataProps} />
      ) : tab === 'errors' ? (
        <Errors {...dataProps} />
      ) : tab === 'incidents' ? (
        <Incidents {...dataProps} />
      ) : tab === 'alerting' ? (
        <Alerting {...dataProps} />
      ) : (
        <Metrics tab={tab} query={query} props={props} />
      )}
    </>
  );
}
