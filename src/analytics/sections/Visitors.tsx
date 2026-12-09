import { useState } from 'react';
import { Activity as ActivityIcon, UsersRound } from 'lucide-react';
import { deviceTypes, eventLabels, trafficSources, visitorTypes } from '../../../shared/analytics';
import type { Activity, NumberedActivityPage } from '../../../shared/analytics';
import type { PageOf, SessionEntry } from '../../../shared/intelligence';
import { ActivityRow } from '../EventRows';
import SessionRows from '../SessionRows';
import { countryLabel, rangeQuery, useNumbered } from '../client';
import type { SectionProps, VisitorsView } from '../client';
import { ExportButton, Pager, Panel, SelectField, StateMessage } from '../ui';

const initial = {
  country: '',
  device: '',
  source: '',
  visitorType: '',
  type: '',
  q: '',
  heartbeats: false,
};
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const codes = [...letters].flatMap((first) => [...letters].map((second) => first + second));
const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const countries: [string, string][] = codes.flatMap((code): [string, string][] => {
  const name = regions.of(code);
  return name && name !== code && name !== 'Unknown Region' ? [[code, name]] : [];
});
countries.sort((a, b) => a[1].localeCompare(b[1]));
const options = (values: readonly string[]): [string, string][] => [
  ['', 'All'],
  ...values.map((item): [string, string] => [item, item]),
];

function eventsPage(value: unknown): PageOf<Activity> {
  const { events, ...page } = value as NumberedActivityPage;
  return { ...page, records: events };
}

export default function Visitors(props: SectionProps & { view: VisitorsView }) {
  const { view } = props;
  const [draft, setDraft] = useState(initial);
  const [filters, setFilters] = useState(initial);
  const [filterVersion, setFilterVersion] = useState(0);
  const update = (values: Partial<typeof initial>) =>
    setDraft((previous) => ({ ...previous, ...values }));
  const params = rangeQuery(props.range);
  for (const key of ['country', 'device', 'source', 'visitorType', 'type', 'q'] as const) {
    if (filters[key]) params.set(key, filters[key]);
  }
  if (view === 'events' && !filters.heartbeats) params.set('heartbeats', 'hide');
  const query = params.toString();

  return (
    <div className="intelligence-stack">
      <nav className="intelligence-subnav" aria-label="Visitors views">
        <a href="#visitors/sessions" aria-current={view === 'sessions' ? 'page' : undefined}>
          <UsersRound size={17} aria-hidden="true" /> Visitor Sessions
        </a>
        <a href="#visitors/events" aria-current={view === 'events' ? 'page' : undefined}>
          <ActivityIcon size={17} aria-hidden="true" /> Individual Events
        </a>
      </nav>
      <form
        className="analytics-panel analytics-filters"
        aria-label="Analytics filters"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters(draft);
          setFilterVersion((version) => version + 1);
        }}
      >
        <SelectField
          label="Country"
          value={draft.country}
          options={[['', 'All'], ['Unknown', countryLabel()], ...countries]}
          onChange={(country) => update({ country })}
        />
        <SelectField
          label="Device"
          value={draft.device}
          options={options(deviceTypes)}
          onChange={(device) => update({ device })}
        />
        <SelectField
          label="Traffic source"
          value={draft.source}
          options={options(trafficSources)}
          onChange={(source) => update({ source })}
        />
        <SelectField
          label="Visitor type"
          value={draft.visitorType}
          options={options(visitorTypes)}
          onChange={(visitorType) => update({ visitorType })}
        />
        <SelectField
          label="Event type"
          value={draft.type}
          options={[['', 'All'], ...Object.entries(eventLabels)]}
          onChange={(type) => update({ type })}
        />
        <label className="intelligence-field">
          <span>Search activity</span>
          <input
            type="search"
            value={draft.q}
            maxLength={80}
            onChange={(event) => update({ q: event.currentTarget.value })}
          />
        </label>
        {view === 'events' && (
          <label className="analytics-toggle">
            <input
              type="checkbox"
              checked={draft.heartbeats}
              disabled={Boolean(draft.type)}
              onChange={(event) => update({ heartbeats: event.currentTarget.checked })}
            />{' '}
            Include engagement updates
          </label>
        )}
        <div className="analytics-filter-buttons">
          <button type="submit" className="analytics-primary">
            Apply filters
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(initial);
              setFilters(initial);
              setFilterVersion((version) => version + 1);
            }}
          >
            Reset
          </button>
        </div>
      </form>
      {view === 'events' ? (
        <Events props={props} query={query} filterVersion={filterVersion} />
      ) : (
        <Sessions props={props} query={query} filterVersion={filterVersion} />
      )}
    </div>
  );
}

function Events({
  props,
  query,
  filterVersion,
}: {
  props: SectionProps;
  query: string;
  filterVersion: number;
}) {
  const { data, error, loading, size, go, resize } = useNumbered(
    'events',
    query,
    props,
    props.preferences.pageSize,
    eventsPage,
    props.preferences.auto,
    filterVersion
  );
  return (
    <Panel
      title="Individual Events"
      className="intelligence-table-panel"
      subtitle="Raw server-received analytics events in IST."
    >
      <ExportButton action="export" query={query} />
      <StateMessage
        error={error}
        loading={loading && !data}
        empty={data && !data.records.length ? 'No activity matches these filters.' : undefined}
      />
      {!!data?.records.length && (
        <>
          <div className="analytics-table-head" aria-hidden="true">
            <span>Received at</span>
            <span>Event &amp; section</span>
            <span>Approx. location</span>
            <span>Device &amp; browser</span>
            <span>Source &amp; session</span>
          </div>
          <ol className="analytics-activities">
            {data.records.map((event) => (
              <ActivityRow event={event} key={event.id} />
            ))}
          </ol>
        </>
      )}
      <Pager data={data} size={size} loading={loading} onPage={go} onSize={resize} />
    </Panel>
  );
}

function Sessions({
  props,
  query,
  filterVersion,
}: {
  props: SectionProps;
  query: string;
  filterVersion: number;
}) {
  const { data, error, loading, size, go, resize } = useNumbered<SessionEntry>(
    'sessions',
    query,
    props,
    props.preferences.pageSize,
    undefined,
    props.preferences.auto,
    filterVersion
  );
  return (
    <Panel
      title="Visitor Sessions"
      className="intelligence-table-panel"
      subtitle="Anonymous sessions with activity in the selected period."
    >
      <StateMessage
        error={error}
        loading={loading && !data}
        empty={data && !data.records.length ? 'No sessions match these filters.' : undefined}
      />
      {!!data?.records.length && <SessionRows records={data.records} asOf={data.asOf} />}
      <Pager
        data={data}
        size={size}
        loading={loading}
        onPage={go}
        onSize={resize}
        name="Session pages"
      />
    </Panel>
  );
}
