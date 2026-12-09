import { useEffect, useRef, useState } from 'react';
import { eventLabels, formatIst, projectLabels } from '../../shared/analytics';
import type { Activity, ActivityPage } from '../../shared/analytics';
import { countryLabel, duration, errorMessage, readable, request } from './client';

type Page = ActivityPage & { asOf: number };

export function SessionJourney({ session, snapshot }: { session: string; snapshot?: number }) {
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
    if (asOf.current || snapshot) params.set('asOf', String(asOf.current ?? snapshot));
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
  }, [session, cursor, snapshot]);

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

export function ActivityRow({ event }: { event: Activity }) {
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
              <div>
                <dt>UTM content</dt>
                <dd>{event.utmContent ?? 'Unknown'}</dd>
              </div>
              <div>
                <dt>Campaign ID</dt>
                <dd>{event.campaignId ?? 'Unknown'}</dd>
              </div>
              {event.seconds !== undefined && (
                <div>
                  <dt>Active duration</dt>
                  <dd>{duration(event.seconds)}</dd>
                </div>
              )}
            </dl>
            <SessionJourney session={event.session} />
          </>
        )}
      </details>
    </li>
  );
}
