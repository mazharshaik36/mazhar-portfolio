import { Clock3, Download, Eye, Info, MousePointer2, Radio, UsersRound } from 'lucide-react';
import { primaryMetrics } from '../../../shared/intelligence';
import type { IntelligenceReport, PrimaryMetric } from '../../../shared/intelligence';
import { RankChart, Trend } from '../Charts';
import SessionRows from '../SessionRows';
import { duration, num, percent, useReport } from '../client';
import type { SectionProps } from '../client';
import { Panel, StateMessage, ViewAll } from '../ui';

const metrics = {
  visitors: ['Unique visitors', UsersRound, 'Distinct anonymous browsers with recorded activity.'],
  pageViews: [
    'Page views',
    Eye,
    'Recorded portfolio page loads. Tab changes do not add page views.',
  ],
  sessions: [
    'Sessions',
    Radio,
    'Distinct anonymous sessions active in this range. Sessions rotate after 30 minutes of inactivity.',
  ],
  averageEngagementSeconds: [
    'Avg. active engagement',
    Clock3,
    'Recorded foreground seconds divided by sessions active in the selected range.',
  ],
  resumeClicks: ['Resume download clicks', Download, 'Clicks on the portfolio resume download.'],
  contactInteractions: [
    'Contact interactions',
    MousePointer2,
    'Contact menu opens and email, LinkedIn, or GitHub link clicks.',
  ],
} as const;

function metricValue(metric: PrimaryMetric, value: number) {
  return metric === 'averageEngagementSeconds' ? duration(value) : num.format(value);
}

export default function Overview(props: SectionProps) {
  const { data, loading, error } = useReport<IntelligenceReport>('report', props);
  if (!data) return <StateMessage loading={loading} error={error} />;
  const { counts, charts } = data;
  return (
    <div className="intelligence-stack">
      {error && <StateMessage error={error} />}
      <section aria-label="Primary metrics" className="intelligence-kpis">
        {primaryMetrics.map((key) => {
          const [label, Icon, definition] = metrics[key];
          const current = counts[key];
          const previous = data.previous[key];
          const comparison =
            previous === undefined
              ? 'Limited comparison data'
              : previous === 0
                ? current === 0
                  ? 'No activity in either period'
                  : 'Previous period: ' + metricValue(key, previous)
                : (current > previous ? '+' : '') +
                  percent((current - previous) / previous) +
                  ' vs previous period';
          return (
            <article className="analytics-panel intelligence-kpi" key={key}>
              <div>
                <span className="intelligence-kpi-icon">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span
                  className="intelligence-definition"
                  tabIndex={0}
                  aria-describedby={'definition-' + key}
                >
                  <Info size={15} aria-hidden="true" />
                  <span id={'definition-' + key} role="tooltip">
                    {definition}
                  </span>
                </span>
              </div>
              <h2>{label}</h2>
              <strong>{metricValue(key, current)}</strong>
              <small>{comparison}</small>
            </article>
          );
        })}
      </section>
      <Trend trend={data.trend} />
      <div className="intelligence-inspection">
        <Panel
          title="Recent visitor sessions"
          action={<ViewAll href="#visitors" name="all sessions" />}
        >
          {data.recent.length ? (
            <SessionRows records={data.recent} asOf={data.updatedAt} compact />
          ) : (
            <StateMessage empty="No sessions recorded in this range." />
          )}
        </Panel>
        <Panel
          title="Engagement at a glance"
          action={<ViewAll href="#engagement" name="engagement" />}
        >
          <dl className="intelligence-secondary">
            <div>
              <dt>Engaged sessions</dt>
              <dd>{num.format(counts.engagedSessions)}</dd>
            </div>
            <div>
              <dt>Returning visitors</dt>
              <dd>{num.format(counts.returning)}</dd>
            </div>
            <div>
              <dt>AI assistant interactions</dt>
              <dd>{num.format(counts.aiInteractions)}</dd>
            </div>
          </dl>
          <h3 className="intelligence-inset-title">Fixed periods · IST</h3>
          <dl className="intelligence-secondary">
            <div>
              <dt>Visitors today</dt>
              <dd>{num.format(counts.today)}</dd>
            </div>
            <div>
              <dt>Visitors yesterday</dt>
              <dd>{num.format(counts.yesterday)}</dd>
            </div>
            <div>
              <dt>Visitors in the last 7 days</dt>
              <dd>{num.format(counts.sevenDays)}</dd>
            </div>
            <div>
              <dt>Visitors in the last 30 days</dt>
              <dd>{num.format(counts.thirtyDays)}</dd>
            </div>
          </dl>
        </Panel>
      </div>
      <div className="intelligence-three-columns">
        <RankChart
          title="Traffic sources"
          data={charts.traffic}
          sessions
          showPercent
          action={<ViewAll href="#traffic" name="sources" />}
        />
        <RankChart
          title="Devices"
          data={charts.devices}
          sessions
          showPercent
          action={<ViewAll href="#traffic" name="devices" />}
        />
        <RankChart
          title="Countries"
          data={charts.countries.slice(0, 5)}
          countries
          sessions
          showPercent
          denominator={counts.sessions}
          action={<ViewAll href="#traffic" name="countries" />}
        />
      </div>
      <RankChart
        title="Most viewed sections"
        data={charts.sections}
        action={<ViewAll href="#engagement" name="section engagement" />}
      />
    </div>
  );
}
