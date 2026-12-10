import { useState } from 'react';
import type { CareerOverviewData } from '../../../shared/career';
import { dayMs } from '../../../shared/analytics';
import { localDate } from '../../../shared/career';
import { rangeQuery } from '../client';
import type { SectionProps } from '../client';
import { Panel, StateMessage } from '../ui';
import { useCareer } from './client';
import {
  ApplicationLink,
  Bars,
  CampaignRates,
  CohortTable,
  Kpis,
  SourceFilter,
} from './presentation';
import { rate, timestamp } from './display';
import type { PortfolioMetrics } from './display';

function AssociatedEngagement({
  params,
  revision,
  ids,
}: {
  params: URLSearchParams;
  revision: number;
  ids: string[];
}) {
  const { data, loading, error } = useCareer<
    PortfolioMetrics & { campaigns: (PortfolioMetrics['campaigns'][number] & { name: string })[] }
  >('career-engagement', params, revision);
  return (
    <>
      <StateMessage loading={loading} error={error} />
      {data && (
        <CampaignRates
          caption="Linked campaign engagement"
          rows={data.campaigns.filter((item) => ids.includes(item.label))}
        />
      )}
    </>
  );
}

export default function CareerOverview({ range, revision, onUpdated }: SectionProps) {
  const [source, setSource] = useState('');
  const params = rangeQuery(range);
  if (source) params.set('careerSource', source);
  const { data, error, loading } = useCareer<CareerOverviewData>(
    'career-overview',
    params,
    revision,
    onUpdated
  );
  const metrics = data?.metrics;
  return (
    <div className="career-stack">
      <div className="career-actions">
        <SourceFilter value={source} onChange={setSource} />
      </div>
      <StateMessage loading={loading} error={error} />
      {data && metrics && (
        <>
          <Kpis
            rows={[
              [
                'Total applications',
                metrics.submitted,
                metrics.saved + ' saved opportunities tracked separately',
              ],
              ['Active applications', metrics.active, 'Submitted and still open'],
              ['Responses received', metrics.responses],
              ['Interviews', metrics.interviewed, 'Applications with a held round'],
              ['Offers', metrics.offers],
              [
                'Response rate',
                rate(metrics.responseRate, metrics.submitted),
                'Responses ÷ submitted',
              ],
              [
                'Interview conversion',
                rate(metrics.interviewRate, metrics.submitted),
                'Interviewed ÷ submitted',
              ],
              ['Follow-ups due', data.dueCount, 'Due today or overdue'],
            ]}
          />
          {!metrics.submitted && !metrics.saved && (
            <p className="analytics-state">
              No applications in this range. <a href="#applications">Open Applications</a> to record
              your first opportunity.
            </p>
          )}
          <div className="career-columns">
            <Panel
              title="Recorded stage reach"
              subtitle="Unique submitted applications reaching each milestone, including skipped stages."
            >
              <Bars
                values={
                  metrics.submitted
                    ? [
                        ['Submitted', metrics.submitted],
                        ['Responded', metrics.responses],
                        ['Interview held', metrics.interviewed],
                        ['Offer recorded', metrics.offers],
                        ['Accepted', metrics.accepted],
                      ]
                    : []
                }
              />
              <p>
                Average response time ·{' '}
                {metrics.averageResponseDays === null
                  ? 'Insufficient data'
                  : metrics.averageResponseDays.toFixed(1) + ' days'}{' '}
                ({metrics.responseSamples} measured)
              </p>
            </Panel>
            <Panel title="Application activity" subtitle="Submissions by week, grouped by Monday.">
              <Bars
                values={data.weeks
                  .filter((item) => item.submitted)
                  .map((item) => [item.label, item.submitted])}
              />
              <details>
                <summary>Daily submissions</summary>
                <Bars
                  values={data.days
                    .filter((item) => item.submitted)
                    .slice(-30)
                    .map((item) => [item.label, item.submitted])}
                />
              </details>
            </Panel>
            <Panel title="Current status">
              <Bars values={data.statuses.map((item) => [item.label, item.total])} />
            </Panel>
            <Panel title="Application sources">
              <Bars values={data.sources.map((item) => [item.label, item.total])} />
            </Panel>
            <CohortTable title="Company performance" rows={data.companies} />
            <CohortTable title="Role category performance" rows={data.roles} />
            <Panel title="Upcoming interviews">
              {data.next.length ? (
                <ul className="career-list">
                  {data.next.map((round) => (
                    <li key={round.id + round.at + round.round}>
                      <a href={'#applications/' + round.id}>{round.company}</a> · {round.round} ·{' '}
                      {timestamp(round.at, data.timezone)}
                    </li>
                  ))}
                </ul>
              ) : (
                <StateMessage empty="No upcoming interview rounds in this cohort." />
              )}
            </Panel>
            <Panel title="Pending follow-ups">
              {data.due.length ? (
                <ul className="career-list">
                  {data.due.map((row) => (
                    <li key={row.id}>
                      {row.title} ·{' '}
                      {row.dateOnly && !row.snoozedUntil
                        ? localDate(Date.parse(row.dueAt), data.timezone)
                        : timestamp(row.snoozedUntil ?? row.dueAt, data.timezone)}
                    </li>
                  ))}
                </ul>
              ) : (
                <StateMessage empty="No due follow-ups in this cohort." />
              )}
              <a className="intelligence-link" href="#follow-ups">
                Open follow-ups
              </a>
            </Panel>
          </div>
          <Panel title="Recent application activity">
            {data.recent.length ? (
              <ul className="career-list">
                {data.recent.map((row) => (
                  <li key={row.id}>
                    <ApplicationLink row={row} /> · {row.status} ·{' '}
                    {Math.max(0, Math.floor((data.updatedAt - row.stageAt) / dayMs))} days in stage
                    {' · '}
                    {Math.max(
                      0,
                      Math.floor(
                        (data.updatedAt -
                          (row.milestones.submitted
                            ? Date.parse(row.milestones.submitted)
                            : row.createdAt)) /
                          dayMs
                      )
                    )}{' '}
                    days old
                  </li>
                ))}
              </ul>
            ) : (
              <StateMessage empty="No recent activity in this cohort." />
            )}
          </Panel>
          <Panel
            title="Associated portfolio campaigns"
            subtitle="Engagement is anonymous and cannot establish who viewed the portfolio or influence on a hiring decision."
          >
            {data.campaignIds.length ? (
              <AssociatedEngagement
                ids={data.campaignIds}
                params={rangeQuery(range)}
                revision={revision}
              />
            ) : (
              <StateMessage empty="No campaigns are associated with applications in this range." />
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
