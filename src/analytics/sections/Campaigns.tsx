import { useState } from 'react';
import { Archive, ArrowUpRight, Clipboard, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  formatIst,
  sections,
  utmCampaigns,
  utmContents,
  utmMedia,
  utmSources,
} from '../../../shared/analytics';
import { campaignUrl } from '../../../shared/intelligence';
import type { CampaignInput, CampaignRow } from '../../../shared/intelligence';
import PortfolioDialog, { DialogCloseButton } from '../../components/modals/PortfolioDialog';
import {
  duration,
  errorMessage,
  num,
  percent,
  post,
  rangeQuery,
  readable,
  useNumbered,
} from '../client';
import type { SectionProps } from '../client';
import { ExportButton, Pager, Panel, SelectField, StateMessage } from '../ui';

const portfolioOrigin = 'https://mazhar-portfolio-gamma.vercel.app';
const channelNames: Record<string, string> = {
  linkedin: 'LinkedIn',
  naukri: 'Naukri',
  indeed: 'Indeed',
  foundit: 'Foundit',
  wellfound: 'Wellfound',
  instahyre: 'Instahyre',
  cutshort: 'Cutshort',
  github: 'GitHub',
  'job-application': 'Direct job application',
  'recruitment-agency': 'Recruitment agency',
  custom: 'Custom channel',
};
const channelName = (channel: string) => channelNames[channel] ?? readable(channel);
const channelOptions = utmSources.map((source): [string, string] => [source, channelName(source)]);
type Mutation =
  | { operation: 'save'; data: CampaignInput; revision: number }
  | { operation: 'delete'; id: string; revision: number }
  | { operation: 'archive'; id: string; revision: number; archived: boolean };
type Change =
  { operation: 'create' } | { operation: 'edit' | 'archive' | 'delete'; row: CampaignRow };

function CampaignEditor({
  existing,
  onClose,
  save,
}: {
  existing?: CampaignRow;
  onClose: () => void;
  save: (mutation: Mutation) => Promise<void>;
}) {
  const [form, setForm] = useState<CampaignInput>(() =>
    existing
      ? {
          id: existing.id,
          name: existing.name,
          source: existing.source,
          medium: existing.medium,
          identifier: existing.identifier,
          content: existing.content,
          destination: existing.destination,
          description: existing.description,
        }
      : {
          id: crypto.randomUUID(),
          name: '',
          source: 'linkedin',
          medium: 'profile',
          identifier: 'job-search',
        }
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const update = (value: Partial<CampaignInput>) =>
    setForm((previous) => ({ ...previous, ...value }));
  const url = campaignUrl(form, portfolioOrigin);

  async function submit() {
    setBusy(true);
    setMessage('');
    try {
      await save({ operation: 'save', data: form, revision: existing?.revision ?? 0 });
    } catch (cause) {
      setMessage(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <PortfolioDialog
      className="intelligence-modal"
      titleId="intelligence-campaign-editor"
      onClose={onClose}
    >
      <header className="case-study-header intelligence-modal-header">
        <h2 id="intelligence-campaign-editor">{existing ? 'Edit campaign' : 'Create campaign'}</h2>
        <DialogCloseButton label="Close campaign editor" onClose={onClose} />
      </header>
      <div className="intelligence-modal-body">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="intelligence-form-grid">
            <label className="intelligence-field">
              <span>Campaign name</span>
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(event) => update({ name: event.currentTarget.value })}
              />
            </label>
            <SelectField
              label="Traffic source"
              value={form.source}
              options={channelOptions}
              onChange={(source) => update({ source: source as CampaignInput['source'] })}
            />
            <SelectField
              label="Medium"
              value={form.medium}
              options={utmMedia.map((value) => [value, readable(value)])}
              onChange={(medium) => update({ medium: medium as CampaignInput['medium'] })}
            />
            <SelectField
              label="Campaign identifier"
              value={form.identifier}
              options={utmCampaigns.map((value) => [value, value])}
              onChange={(identifier) =>
                update({ identifier: identifier as CampaignInput['identifier'] })
              }
            />
            <SelectField
              label="Content label"
              value={form.content ?? ''}
              options={[
                ['', 'None'],
                ...utmContents.map((value): [string, string] => [value, readable(value)]),
              ]}
              onChange={(content) =>
                update({ content: (content || undefined) as CampaignInput['content'] })
              }
            />
            <SelectField
              label="Destination section"
              value={form.destination ?? ''}
              options={[
                ['', 'Portfolio home'],
                ...sections.map((value): [string, string] => [value, readable(value)]),
              ]}
              onChange={(destination) =>
                update({ destination: (destination || undefined) as CampaignInput['destination'] })
              }
            />
          </div>
          <label className="intelligence-field intelligence-campaign-note">
            <span>Private description</span>
            <textarea
              rows={3}
              maxLength={500}
              value={form.description ?? ''}
              onChange={(event) => update({ description: event.currentTarget.value })}
            />
          </label>
          <label className="intelligence-field intelligence-campaign-note">
            <span>Shareable portfolio URL</span>
            <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <p className="analytics-muted">
            The link contains approved channel labels and a random identifier. The campaign name and
            description stay in the dashboard.
          </p>
          {message && (
            <p role="status" className="intelligence-inline-message">
              {message}
            </p>
          )}
          <div className="intelligence-dialog-actions">
            <button
              type="button"
              className="dialog-action"
              onClick={() => {
                void navigator.clipboard.writeText(url).then(
                  () => setMessage('Campaign link copied.'),
                  () => setMessage('Select the URL to copy it.')
                );
              }}
            >
              <Clipboard size={16} aria-hidden="true" /> Copy link
            </button>
            <a className="dialog-action" href={url} target="_blank" rel="noopener noreferrer">
              Open link <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <button
              type="submit"
              className="dialog-action analytics-primary"
              disabled={busy}
              aria-busy={busy}
            >
              Save campaign
            </button>
          </div>
        </form>
      </div>
    </PortfolioDialog>
  );
}

function CampaignConfirmation({
  row,
  operation,
  onClose,
  save,
}: {
  row: CampaignRow;
  operation: 'archive' | 'delete';
  onClose: () => void;
  save: (mutation: Mutation) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label =
    operation === 'delete'
      ? 'Delete campaign'
      : row.archived
        ? 'Restore campaign'
        : 'Archive campaign';
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const identity = { id: row.id, revision: row.revision };
      await save(
        operation === 'delete'
          ? { operation, ...identity }
          : { operation, ...identity, archived: !row.archived }
      );
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <PortfolioDialog
      className="intelligence-modal intelligence-confirmation"
      titleId="intelligence-confirm-title"
      onClose={onClose}
    >
      <header className="case-study-header intelligence-modal-header">
        <h2 id="intelligence-confirm-title">{label}</h2>
        <DialogCloseButton label="Close confirmation" onClose={onClose} />
      </header>
      <div className="intelligence-modal-body">
        <p>
          <strong>{row.name}</strong>
        </p>
        <p className="analytics-muted">
          {operation === 'delete'
            ? 'This removes the private campaign and its listing. Historical visitor events keep their original campaign attribution. Use Archive to keep campaign-level reports available.'
            : row.archived
              ? 'This returns the campaign to the active list.'
              : 'This moves the campaign to the archived list. Existing analytics and shared links remain available.'}
        </p>
        {error && (
          <p className="intelligence-inline-message" role="alert">
            {error}
          </p>
        )}
        <div className="intelligence-dialog-actions">
          <button type="button" className="dialog-action" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={
              'dialog-action ' +
              (operation === 'delete' ? 'intelligence-danger' : 'analytics-primary')
            }
            disabled={busy}
            aria-busy={busy}
            onClick={() => void confirm()}
          >
            {label}
          </button>
        </div>
      </div>
    </PortfolioDialog>
  );
}

export default function Campaigns(props: SectionProps) {
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [channel, setChannel] = useState('');
  const [sort, setSort] = useState('created');
  const [change, setChange] = useState<Change>();
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const params = rangeQuery(props.range);
  params.set('status', status);
  params.set('sort', sort);
  if (search) params.set('search', search);
  if (channel) params.set('channel', channel);
  const query = params.toString();
  const resource = useNumbered<CampaignRow>('campaigns', query, {
    ...props,
    revision: props.revision + revision,
  });

  async function save(mutation: Mutation) {
    await post('campaign-write', mutation);
    setChange(undefined);
    setRevision((value) => value + 1);
    setMessage(
      mutation.operation === 'save'
        ? 'Campaign saved.'
        : mutation.operation === 'delete'
          ? 'Campaign deleted.'
          : mutation.archived
            ? 'Campaign archived.'
            : 'Campaign restored.'
    );
  }

  return (
    <div className="intelligence-stack">
      <ExportButton action="campaign-export" query={query} />
      <form
        className="analytics-panel intelligence-inline-filters"
        aria-label="Campaign filters"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft.trim());
        }}
      >
        <label className="intelligence-field">
          <span>Search campaigns</span>
          <input
            type="search"
            maxLength={80}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
        </label>
        <button type="submit">Search</button>
        <SelectField
          label="Status"
          value={status}
          options={[
            ['active', 'Active'],
            ['archived', 'Archived'],
            ['all', 'All'],
          ]}
          onChange={setStatus}
        />
        <SelectField
          label="Source"
          value={channel}
          options={[['', 'All channels'], ...channelOptions]}
          onChange={setChannel}
        />
        <SelectField
          label="Sort"
          value={sort}
          options={[
            ['created', 'Recently created'],
            ['sessions', 'Most sessions'],
            ['visitors', 'Most visitors'],
            ['activity', 'Latest activity'],
            ['name', 'Campaign name'],
          ]}
          onChange={setSort}
        />
      </form>
      <Panel
        title="Campaign performance"
        className="intelligence-table-panel"
        action={
          <button
            type="button"
            className="analytics-primary"
            onClick={() => setChange({ operation: 'create' })}
          >
            <Plus size={17} aria-hidden="true" /> Create campaign
          </button>
        }
      >
        {message && (
          <p className="intelligence-inline-message" role="status">
            {message}
          </p>
        )}
        <StateMessage
          error={resource.error}
          loading={resource.loading && !resource.data}
          empty={
            resource.data && !resource.data.records.length
              ? 'No campaigns match these filters.'
              : undefined
          }
        />
        <ul className="intelligence-campaigns">
          {resource.data?.records.map((row) => (
            <li key={row.id} className="intelligence-campaign">
              <div className="intelligence-campaign-header">
                <div>
                  <h3>{row.name}</h3>
                  <p>
                    {channelName(row.source)} · {row.medium} · {row.identifier}
                  </p>
                </div>
                <span className="intelligence-pill">{row.archived ? 'Archived' : 'Active'}</span>
              </div>
              <dl className="intelligence-campaign-metrics">
                <div>
                  <dt>Visitors</dt>
                  <dd>{num.format(row.metrics.visitors)}</dd>
                </div>
                <div>
                  <dt>Sessions</dt>
                  <dd>{num.format(row.metrics.sessions)}</dd>
                </div>
                <div>
                  <dt>Page views</dt>
                  <dd>{num.format(row.metrics.pageViews)}</dd>
                </div>
                <div>
                  <dt>Engaged sessions</dt>
                  <dd>{num.format(row.metrics.engagedSessions)}</dd>
                </div>
                <div>
                  <dt>Engagement rate</dt>
                  <dd>{row.metrics.sessions ? percent(row.metrics.engagementRate) : '—'}</dd>
                </div>
                <div>
                  <dt>Avg. active time</dt>
                  <dd>{duration(row.metrics.averageEngagementSeconds)}</dd>
                </div>
                <div>
                  <dt>Resume interactions</dt>
                  <dd>{num.format(row.metrics.resumeInteractions)}</dd>
                </div>
                <div>
                  <dt>Contact interactions</dt>
                  <dd>{num.format(row.metrics.contactInteractions)}</dd>
                </div>
              </dl>
              <div className="intelligence-campaign-meta">
                <p>Created {formatIst(row.createdAt)}</p>
                <p>
                  {row.metrics.lastActivity
                    ? 'Last activity ' + formatIst(row.metrics.lastActivity)
                    : 'No activity in this range.'}
                </p>
              </div>
              <div className="intelligence-campaign-actions">
                <button type="button" onClick={() => setChange({ operation: 'edit', row })}>
                  <Pencil size={15} aria-hidden="true" /> Edit
                </button>
                <button type="button" onClick={() => setChange({ operation: 'archive', row })}>
                  <Archive size={15} aria-hidden="true" /> {row.archived ? 'Restore' : 'Archive'}
                </button>
                <button type="button" onClick={() => setChange({ operation: 'delete', row })}>
                  <Trash2 size={15} aria-hidden="true" /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
        <Pager
          data={resource.data}
          size={resource.size}
          loading={resource.loading}
          onPage={resource.go}
          onSize={resource.resize}
          name="Campaign pages"
        />
      </Panel>
      {change &&
        (change.operation === 'create' || change.operation === 'edit' ? (
          <CampaignEditor
            existing={change.operation === 'edit' ? change.row : undefined}
            onClose={() => setChange(undefined)}
            save={save}
          />
        ) : (
          <CampaignConfirmation
            row={change.row}
            operation={change.operation}
            onClose={() => setChange(undefined)}
            save={save}
          />
        ))}
    </div>
  );
}
