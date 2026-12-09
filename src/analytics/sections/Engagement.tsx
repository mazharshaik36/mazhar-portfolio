import { useState } from 'react';
import { deviceTypes, trafficSources } from '../../../shared/analytics';
import { engagementWeights, funnelStages } from '../../../shared/intelligence';
import type { IntelligenceReport, SessionEntry } from '../../../shared/intelligence';
import { RankChart } from '../Charts';
import SessionRows from '../SessionRows';
import { num, percent, rangeQuery, useNumbered, useReport } from '../client';
import type { SectionProps } from '../client';
import { Pager, Panel, SelectField, StateMessage } from '../ui';

function Funnel({ values }: { values: number[] }) {
  const first = values[0];
  const last = values.at(-1) ?? 0;
  return (
    <Panel
      title="Sequential engagement funnel"
      subtitle="Stages count anonymous sessions once, in chronological order within the selected IST period."
    >
      <div className="intelligence-funnel-total">
        <span>Overall conversion</span>
        <strong>{first ? percent(last / first) : '—'}</strong>
        <small>
          {num.format(last)} of {num.format(first)} entry sessions reached contact in order.
        </small>
      </div>
      <ol className="intelligence-funnel">
        {funnelStages.map((label, index) => {
          const count = values[index];
          const prior = index ? values[index - 1] : 0;
          const drop = prior - count;
          return (
            <li key={label}>
              <div>
                <strong>{label}</strong>
                <span>{num.format(count)} sessions</span>
              </div>
              <span className="intelligence-meter" aria-hidden="true">
                <i style={{ width: first ? percent(count / first) : '0%' }} />
              </span>
              <small>
                {index === 0
                  ? 'Sessions entering the funnel in this period'
                  : prior
                    ? percent(count / prior) +
                      ' continued · ' +
                      num.format(drop) +
                      ' dropped off (' +
                      percent(drop / prior) +
                      ')'
                    : 'No sessions entered the preceding stage'}
              </small>
            </li>
          );
        })}
      </ol>
      <p className="analytics-muted">
        Each stage must appear in the selected period. A visit may take a different path and still
        count in feature engagement.
      </p>
    </Panel>
  );
}

const options = (values: readonly string[]): [string, string][] => [
  ['', 'All'],
  ...values.map((value): [string, string] => [value, value]),
];

export default function Engagement(props: SectionProps) {
  const [device, setDevice] = useState('');
  const [source, setSource] = useState('');
  const params = rangeQuery(props.range);
  if (device) params.set('device', device);
  if (source) params.set('source', source);
  const query = params.toString();
  const report = useReport<IntelligenceReport>('report', props, props.preferences.auto, query);
  const sessions = useNumbered<SessionEntry>(
    'engaged',
    query,
    props,
    props.preferences.pageSize,
    undefined,
    false
  );
  return (
    <div className="intelligence-stack">
      <div className="analytics-panel intelligence-inline-filters">
        <SelectField
          label="Device"
          value={device}
          options={options(deviceTypes)}
          onChange={setDevice}
        />
        <SelectField
          label="Traffic source"
          value={source}
          options={options(trafficSources)}
          onChange={setSource}
        />
      </div>
      <StateMessage error={report.error} loading={report.loading && !report.data} />
      {report.data && (
        <>
          <div className="intelligence-two-columns">
            <Funnel values={report.data.funnel} />
            <RankChart
              title="Feature engagement"
              caption="Independent usage, counted once per session and feature."
              data={report.data.features}
              sessions
            />
          </div>
          <div className="intelligence-two-columns">
            <RankChart title="Project views" data={report.data.charts.projects} />
            <RankChart title="Case study opens" data={report.data.charts.cases} />
            <RankChart
              title="Resume downloads by date"
              data={report.data.charts.resume.filter(([, count]) => count > 0)}
            />
            <RankChart title="AI assistant activity" data={report.data.charts.ai} />
          </div>
        </>
      )}
      <Panel
        title="High-engagement sessions"
        className="intelligence-table-panel"
        subtitle="Heuristic scores of 30 or higher."
      >
        <details className="intelligence-score-method">
          <summary>How engagement scores are calculated</summary>
          <p>
            Each category counts once. The total is capped at 100. The score describes recorded
            activity.
          </p>
          <ul>
            {Object.values(engagementWeights).map(([label, value]) => (
              <li key={label}>
                {label} +{value}
              </li>
            ))}
          </ul>
        </details>
        <StateMessage
          error={sessions.error}
          loading={sessions.loading && !sessions.data}
          empty={
            sessions.data && !sessions.data.records.length
              ? 'No sessions scored 30 or higher in this period.'
              : undefined
          }
        />
        {!!sessions.data?.records.length && (
          <SessionRows records={sessions.data.records} asOf={sessions.data.asOf} />
        )}
        <Pager
          data={sessions.data}
          size={sessions.size}
          loading={sessions.loading}
          onPage={sessions.go}
          onSize={sessions.resize}
          name="Engagement pages"
        />
      </Panel>
    </div>
  );
}
