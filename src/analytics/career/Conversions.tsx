import { useState } from 'react';
import { rangeQuery } from '../client';
import type { SectionProps } from '../client';
import { Panel, StateMessage } from '../ui';
import { useCareer } from './client';
import { CampaignRates, CohortTable, Kpis, SourceFilter } from './presentation';
import { rate } from './display';
import type { Cohort, Metrics, PortfolioMetrics } from './display';

type Career = {
  current: Metrics;
  previous: Metrics;
  from: string;
  through: string;
  sources: Cohort;
  roles: Cohort;
  campaigns: Cohort;
  updatedAt: number;
};
type Engagement = PortfolioMetrics & {
  campaigns: (PortfolioMetrics['campaigns'][number] & { name: string })[];
};

export default function Conversions({ range, revision, onUpdated }: SectionProps) {
  const [source, setSource] = useState('');
  const date = rangeQuery(range);
  const params = new URLSearchParams(date);
  if (source) params.set('careerSource', source);
  const career = useCareer<Career>('career-conversions', params, revision, onUpdated);
  const engagement = useCareer<Engagement>('career-engagement', date, revision);
  const outcomes = career.data?.current;
  const prior = career.data?.previous;
  const portfolio = engagement.data?.overall;
  const before = engagement.data?.previous;
  return (
    <div className="career-stack">
      <Panel
        title="Portfolio Engagement"
        subtitle="Anonymous activity by traffic source and campaign."
      >
        <StateMessage loading={engagement.loading} error={engagement.error} />
        {portfolio && (
          <>
            <Kpis
              rows={[
                ['Anonymous visitors', portfolio.visitors],
                ['Sessions', portfolio.sessions],
                [
                  'Average engagement score',
                  portfolio.averageScore === null
                    ? 'N/A'
                    : portfolio.averageScore.toFixed(0) + '/100',
                ],
                ['Resume interactions', portfolio.resumeInteractions],
                ['Contact interactions', portfolio.contactInteractions],
                [
                  'Project session rate',
                  rate(portfolio.projectSessions / portfolio.sessions, portfolio.sessions, 5),
                ],
              ]}
            />
            <p>
              Interaction rates count distinct sessions with an observed resume, contact, or project
              action divided by tracked sessions in that group. Rates require five sessions. A
              resume click records intent to download.
            </p>
            <p>
              {before && before.sessions >= 5 && portfolio.sessions >= 5
                ? `Previous equal-length period · ${before.sessions} sessions · ${rate(before.resumeSessions / before.sessions, before.sessions, 5)} resume · ${rate(before.contactSessions / before.sessions, before.sessions, 5)} contact`
                : 'Previous-period comparison · Insufficient retained sessions.'}
            </p>
            <h3>Traffic source conversion</h3>
            <CampaignRates rows={engagement.data!.sources} caption="Traffic source conversion" />
            <h3>Campaign conversion</h3>
            <CampaignRates rows={engagement.data!.campaigns} caption="Campaign conversion" />
          </>
        )}
      </Panel>
      <Panel
        title="Career Outcomes"
        subtitle="Owner-recorded application milestones. Campaign associations cannot establish causation or visitor identity."
      >
        <SourceFilter value={source} onChange={setSource} />
        <StateMessage loading={career.loading} error={career.error} />
        {outcomes && prior && (
          <>
            <p>
              {career.data!.from} through {career.data!.through} · Cohorts use recorded submission
              dates.
            </p>
            <Kpis
              rows={[
                ['Submitted applications', outcomes.submitted],
                ['Responses', outcomes.responses],
                ['Interviews', outcomes.interviewed],
                ['Offers', outcomes.offers],
                ['Accepted offers', outcomes.accepted],
                ['Rejections', outcomes.rejected],
                ['Withdrawals', outcomes.withdrawn],
                ['Application response rate', rate(outcomes.responseRate, outcomes.submitted, 5)],
                ['Application-to-interview', rate(outcomes.interviewRate, outcomes.submitted, 5)],
                ['Interview-to-offer', rate(outcomes.interviewOfferRate, outcomes.interviewed, 5)],
              ]}
            />
            <p>
              Response and interview rates use submitted applications. Interview-to-offer uses
              interviewed applications and counts offers recorded on or after a held interview.
              Rates require five eligible applications.
            </p>
            <p>
              Previous equal-length period · {prior.submitted} submitted ·{' '}
              {rate(prior.responseRate, prior.submitted, 5)} response ·{' '}
              {rate(prior.interviewRate, prior.submitted, 5)} interview conversion
            </p>
          </>
        )}
      </Panel>
      {career.data && (
        <div className="career-columns">
          <CohortTable title="Application source effectiveness" rows={career.data.sources} />
          <CohortTable title="Role category performance" rows={career.data.roles} />
          <CohortTable
            title="Campaign-associated application outcomes"
            rows={career.data.campaigns}
          />
        </div>
      )}
    </div>
  );
}
