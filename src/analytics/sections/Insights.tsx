import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { formatIst } from '../../../shared/analytics';
import type {
  InsightRecommendation,
  Insights as InsightResult,
  IntelligenceReport,
} from '../../../shared/intelligence';
import { errorMessage, num, post, rangeQuery, useReport } from '../client';
import type { SectionProps } from '../client';
import { Panel, StateMessage } from '../ui';

const recommendations: Record<InsightRecommendation, string> = {
  'referral-links':
    'Use approved campaign links for the channels you actively share. Compare their session engagement once each has enough activity.',
  'project-navigation':
    'Test a clearer path from Experience to the most relevant project or case study. Compare the same funnel stages before and after.',
  'resume-placement':
    'Test a more prominent resume entry point where visitors already read about your work. Track download clicks over comparable periods.',
  'contact-placement':
    'Test a clear contact action next to the strongest project or experience evidence. Measure recorded contact interactions over comparable periods.',
  'mobile-journey':
    'Review the project-to-contact flow on a narrow screen. Compare recorded engagement for sufficiently sized device groups.',
  'measure-campaigns':
    'Give each recruitment channel its own tracked campaign link. Compare the results after each campaign has enough recorded sessions.',
};

const topics = {
  traffic: 'Traffic sources',
  campaigns: 'Campaign performance',
  funnel: 'Funnel progression',
  sections: 'Portfolio sections',
  resume: 'Resume interactions',
  contact: 'Contact interactions',
  devices: 'Device engagement',
};

function Generation({ query, report }: { query: string; report?: IntelligenceReport }) {
  const [result, setResult] = useState<InsightResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  async function generate() {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await post(
        'insights',
        { regenerate: Boolean(result) },
        new URLSearchParams(query),
        controller.signal
      );
      const data = (await response.json()) as InsightResult;
      if (!controller.signal.aborted) setResult(data);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      requestRef.current = null;
    }
  }

  return (
    <div className="intelligence-stack">
      <Panel
        title="Executive engagement summary"
        action={
          <button
            className="analytics-primary intelligence-generate"
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void generate()}
          >
            {result ? (
              <RefreshCw size={16} aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {result ? 'Regenerate Insights' : 'Generate Insights'}
          </button>
        }
      >
        <div className="intelligence-insight-summary">
          {report && (
            <p>
              <strong>{num.format(report.counts.sessions)} sessions</strong> in the selected period.
              Analytics updated {formatIst(report.updatedAt)}.
            </p>
          )}
          {!result && (
            <p className="analytics-muted">
              Generate a report to check sample sufficiency and review the available observations.
            </p>
          )}
          {busy && <p role="status">Preparing insight report…</p>}
          {error && <p role="alert">{error}</p>}
          {result && (
            <>
              <div className="intelligence-insight-badges">
                <span className="intelligence-pill">
                  {result.status === 'insufficient'
                    ? 'Insufficient data'
                    : result.status === 'gemini'
                      ? 'Gemini-prioritized'
                      : 'Rule-based'}
                </span>
                <span className="intelligence-pill">
                  {result.cached ? 'Cached report' : 'New report'}
                </span>
              </div>
              {result.status === 'insufficient' && (
                <p role="status">
                  This period has {num.format(result.sessions)} sessions. At least{' '}
                  {num.format(result.minimumSessions)} are required for recommendations.
                </p>
              )}
              <dl className="intelligence-details">
                <div>
                  <dt>Analysis period</dt>
                  <dd>
                    {formatIst(result.start)} to {formatIst(Math.max(result.start, result.end - 1))}
                  </dd>
                </div>
                <div>
                  <dt>Data updated</dt>
                  <dd>{formatIst(result.dataUpdatedAt)}</dd>
                </div>
                <div>
                  <dt>Generated</dt>
                  <dd>{formatIst(result.generatedAt)}</dd>
                </div>
                <div>
                  <dt>Sample assessed</dt>
                  <dd>{num.format(result.sessions)} sessions</dd>
                </div>
              </dl>
            </>
          )}
        </div>
      </Panel>
      {result && (
        <div className="intelligence-two-columns">
          <Panel title="Observations">
            {result.observations.length ? (
              <dl className="intelligence-observations">
                {result.observations.map(({ topic, text }) => (
                  <div key={topic}>
                    <dt>{topics[topic]}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <StateMessage empty="No cohorts in this period met the reporting threshold." />
            )}
          </Panel>
          <Panel title="Recommendations">
            {result.recommendations.length ? (
              <ul className="intelligence-recommendations">
                {result.recommendations.map((item) => (
                  <li key={item}>{recommendations[item]}</li>
                ))}
              </ul>
            ) : (
              <StateMessage empty="No recommendations are available for this report." />
            )}
          </Panel>
          <Panel title="Data limitations">
            <p className="analytics-muted">
              Cohorts below {result.minimumCohort} sessions are withheld. These records cover
              measured interactions from eligible visitors. Hiring outcomes and visitor identities
              are unknown.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}

export default function Insights(props: SectionProps) {
  const { data, error } = useReport<IntelligenceReport>('report', props, false);
  const query = rangeQuery(props.range).toString();
  return (
    <>
      {error && <StateMessage error={error} />}
      <Generation key={query} query={query} report={data} />
    </>
  );
}
