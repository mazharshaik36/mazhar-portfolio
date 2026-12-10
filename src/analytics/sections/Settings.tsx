import { lazy, Suspense, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { activityPageSizes } from '../../../shared/analytics';
import type { Summary } from '../../../shared/analytics';
import { errorMessage, post, useReport } from '../client';
import type { Preferences, SectionProps, VisitorsView } from '../client';
import { Panel, SelectField, StateMessage } from '../ui';

const CareerSettings = lazy(() => import('../career/Settings'));

export default function Settings({
  props,
  update,
}: {
  props: SectionProps;
  update: (value: Partial<Preferences>) => void;
}) {
  const [revision, setRevision] = useState(0);
  const [career, setCareer] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, error, loading } = useReport<
    Pick<Summary, 'retentionDays' | 'trackingEnabled' | 'excluded' | 'updatedAt'>
  >('settings', { ...props, revision: props.revision + revision }, false, '');
  const { preferences } = props;
  async function exclusion(excluded: boolean) {
    setBusy(true);
    setMessage('');
    try {
      await post('preference', { excluded });
      setRevision((value) => value + 1);
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="intelligence-two-columns">
      <Panel title="Analytics collection">
        <StateMessage loading={loading && !data} error={error || message} />
        {data && (
          <div className="intelligence-settings">
            <strong className="intelligence-pill">
              {data.trackingEnabled ? 'Collection enabled' : 'Collection disabled'}
            </strong>
            <p>
              {data.excluded
                ? 'This browser is excluded after sign-out.'
                : 'Signed-in visits from this browser are excluded.'}
            </p>
            <button
              type="button"
              disabled={busy || loading}
              onClick={() => void exclusion(!data.excluded)}
            >
              {data.excluded ? 'Re-enable tracking for this browser' : 'Exclude this browser'}
            </button>
          </div>
        )}
      </Panel>
      <Panel title="Dashboard preferences">
        <div className="intelligence-settings">
          <label className="analytics-toggle">
            <input
              type="checkbox"
              checked={preferences.auto}
              onChange={(event) => update({ auto: event.currentTarget.checked })}
            />{' '}
            Auto-refresh (30s)
          </label>
          <label className="analytics-toggle">
            <input
              type="checkbox"
              checked={preferences.collapsed}
              onChange={(event) => update({ collapsed: event.currentTarget.checked })}
            />{' '}
            Start with sidebar collapsed
          </label>
          <SelectField
            label="Default rows per page"
            value={String(preferences.pageSize)}
            options={activityPageSizes.map((value) => [String(value), String(value)])}
            onChange={(value) => update({ pageSize: Number(value) })}
          />
          <SelectField
            label="Default Visitors view"
            value={preferences.view}
            options={[
              ['sessions', 'Visitor Sessions'],
              ['events', 'Individual Events'],
            ]}
            onChange={(value) => update({ view: value as VisitorsView })}
          />
        </div>
      </Panel>
      <Panel title="Data and privacy">
        <div className="intelligence-settings">
          {data && (
            <p>
              Activity is retained for up to <strong>{data.retentionDays} days</strong>.
            </p>
          )}
          <p>
            Timestamps and reporting boundaries use Asia/Kolkata (IST). Activity is anonymous and
            locations are approximate.
          </p>
          <p>
            Consent requirements, opt-out, and Global Privacy Control are enforced on collection.
            Owner browser exclusion persists after sign-out.
          </p>
          <a className="intelligence-link" href="/?privacy=1">
            Open the portfolio privacy disclosure <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </Panel>
      <Panel title="Career Intelligence">
        <button type="button" aria-expanded={career} onClick={() => setCareer((value) => !value)}>
          {career ? 'Close career settings' : 'Open career settings'}
        </button>
        {career && (
          <Suspense fallback={<StateMessage loading />}>
            <CareerSettings revision={props.revision} />
          </Suspense>
        )}
      </Panel>
    </div>
  );
}
