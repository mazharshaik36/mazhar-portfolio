import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { formatIst } from '../../shared/analytics';
import { engagementWeights } from '../../shared/intelligence';
import type { SessionEntry } from '../../shared/intelligence';
import PortfolioDialog, { DialogCloseButton } from '../components/modals/PortfolioDialog';
import { SessionJourney } from './EventRows';
import { countryLabel, duration, readable } from './client';

export default function SessionRows({
  records,
  asOf,
  compact = false,
}: {
  records: SessionEntry[];
  asOf: number;
  compact?: boolean;
}) {
  const [selected, setSelected] = useState<SessionEntry>();
  return (
    <>
      <ul className={'intelligence-sessions' + (compact ? ' intelligence-sessions-compact' : '')}>
        {records.map((row) => (
          <li className="intelligence-session-row" key={row.session}>
            <div>
              <time dateTime={new Date(row.startedAt ?? row.firstSeen).toISOString()}>
                {formatIst(row.startedAt ?? row.firstSeen)}
              </time>
              <small>
                {row.startedAt === null ? 'First retained event · ' : ''}
                {row.visitorType} visitor
              </small>
            </div>
            <div>
              <strong>
                {row.city ? row.city + ', ' : ''}
                {countryLabel(row.country)}
              </strong>
              <small>
                {row.device} · {row.browser ?? 'Unknown browser'}
              </small>
            </div>
            {!compact && (
              <div>
                <strong>{row.source}</strong>
                <small>{row.campaignName ?? row.utmCampaign ?? 'No campaign label'}</small>
              </div>
            )}
            <div>
              <strong>{duration(row.activeSeconds)}</strong>
              <small>{row.interactions} interactions</small>
            </div>
            {!compact && (
              <span className="intelligence-score" title="Heuristic engagement score">
                {row.score}
                <small>/100</small>
              </span>
            )}
            <button
              type="button"
              className="intelligence-row-action"
              onClick={() => setSelected(row)}
            >
              Details <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <PortfolioDialog
          className="intelligence-modal"
          titleId="intelligence-session-title"
          onClose={() => setSelected(undefined)}
        >
          <header className="case-study-header intelligence-modal-header">
            <h2 id="intelligence-session-title">Session details</h2>
            <DialogCloseButton
              label="Close session details"
              onClose={() => setSelected(undefined)}
            />
          </header>
          <section
            className="intelligence-modal-body"
            aria-label="Session summary and timeline"
            tabIndex={0}
          >
            <dl className="intelligence-details">
              <div>
                <dt>{selected.startedAt === null ? 'First retained event' : 'Session start'}</dt>
                <dd>{formatIst(selected.startedAt ?? selected.firstSeen)}</dd>
              </div>
              <div>
                <dt>Approximate location</dt>
                <dd>
                  {[selected.city, selected.region, countryLabel(selected.country)]
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
              <div>
                <dt>Device and browser</dt>
                <dd>
                  {selected.device} · {selected.browser ?? 'Unknown'}
                </dd>
              </div>
              <div>
                <dt>Attribution</dt>
                <dd>
                  {selected.source}
                  {selected.campaignName || selected.utmCampaign
                    ? ' · ' + (selected.campaignName ?? selected.utmCampaign)
                    : ''}
                </dd>
              </div>
              <div>
                <dt>Active duration in range</dt>
                <dd>{duration(selected.activeSeconds)}</dd>
              </div>
              <div>
                <dt>Visitor type</dt>
                <dd>{selected.visitorType}</dd>
              </div>
              <div>
                <dt>Sections explored in range</dt>
                <dd>
                  {selected.sections.map(([label]) => readable(label)).join(', ') ||
                    'None recorded'}
                </dd>
              </div>
              <div>
                <dt>Projects or case studies in range</dt>
                <dd>{selected.projects.map(([label]) => label).join(', ') || 'None recorded'}</dd>
              </div>
            </dl>
            <div className="intelligence-session-score">
              <h3>Engagement score · {selected.score}/100</h3>
              <p>Each category contributes once. The total is capped at 100.</p>
              {selected.contributions.length ? (
                <ul>
                  {selected.contributions.map((key) => {
                    const [label, weight] = engagementWeights[key];
                    return (
                      <li key={key}>
                        {label} +{weight}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>No scored interactions in this range.</p>
              )}
            </div>
            <h3>Chronological timeline</h3>
            <p className="analytics-muted">
              Times show server receipt in IST. The timeline includes retained activity outside the
              selected range.
            </p>
            <SessionJourney session={selected.session} snapshot={asOf} />
          </section>
        </PortfolioDialog>
      )}
    </>
  );
}
