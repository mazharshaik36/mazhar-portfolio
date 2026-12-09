import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Activity,
  CalendarDays,
  Clock3,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  Settings2,
  Sparkles,
  Tags,
  UsersRound,
} from 'lucide-react';
import {
  activityPageSizes,
  analyticsFavicon,
  analyticsPath,
  dayMs,
  formatIst,
  istDate,
  istStart,
} from '../../shared/analytics';
import type { Preset, Summary } from '../../shared/analytics';
import { healthTabs } from '../../shared/observability';
import type { HealthTab } from '../../shared/observability';
import PortfolioDialog, { DialogCloseButton } from '../components/modals/PortfolioDialog';
import { defaults, errorMessage, post, preferenceKey, useReport } from './client';
import type {
  DateRange,
  Preferences,
  SectionProps,
  VisitorsView,
  WorkspaceSection,
} from './client';
import { Panel, SelectField, StateMessage } from './ui';
import './dashboard.css';

const Overview = lazy(() => import('./sections/Overview'));
const Visitors = lazy(() => import('./sections/Visitors'));
const Traffic = lazy(() => import('./sections/Traffic'));
const Engagement = lazy(() => import('./sections/Engagement'));
const Campaigns = lazy(() => import('./sections/Campaigns'));
const Insights = lazy(() => import('./sections/Insights'));
const Health = lazy(() => import('./health/Health'));

const navigation = [
  {
    id: 'overview',
    title: 'Overview',
    icon: LayoutDashboard,
    description: 'Portfolio reach, visitor activity, and engagement at a glance.',
  },
  {
    id: 'visitors',
    title: 'Visitors',
    icon: UsersRound,
    description: 'Explore anonymous sessions and the events recorded within them.',
  },
  {
    id: 'engagement',
    title: 'Engagement',
    icon: Gauge,
    description: 'Follow the paths visitors take through projects, resumes, and contact.',
  },
  {
    id: 'traffic',
    title: 'Traffic Sources',
    icon: Radio,
    description: 'See where visitors arrive from, when they visit, and how they interact.',
  },
  {
    id: 'campaigns',
    title: 'Campaigns',
    icon: Tags,
    description: 'Create tracked portfolio links and review the traffic they generate.',
  },
  {
    id: 'insights',
    title: 'AI Insights',
    icon: Sparkles,
    description: 'Review evidence-backed observations and choose portfolio experiments.',
  },
  {
    id: 'system-health',
    title: 'System Health',
    icon: Activity,
    description: 'Observed service health, operational performance, incidents, and alert delivery.',
  },
  {
    id: 'settings',
    title: 'Settings',
    icon: Settings2,
    description: 'Manage collection preferences and review privacy and retention.',
  },
] as const;

const ranges: [Preset, string][] = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['24h', 'Last 24 hours'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'],
  ['custom', 'Custom range'],
];

function getLocation(): { active: WorkspaceSection; view?: VisitorsView; health: HealthTab } {
  const [section, view] = location.hash.slice(1).split('/');
  const active = navigation.find((item) => item.id === section)?.id ?? 'overview';
  const health = healthTabs.find(([tab]) => tab === view)?.[0] ?? 'overview';
  return { active, view: view === 'events' || view === 'sessions' ? view : undefined, health };
}

function readPreferences(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}') as Partial<Preferences>;
    return {
      collapsed: data.collapsed === true,
      auto: data.auto === true,
      pageSize: activityPageSizes.some((value) => value === data.pageSize)
        ? data.pageSize!
        : defaults.pageSize,
      view: data.view === 'events' ? 'events' : defaults.view,
    };
  } catch {
    return defaults;
  }
}

const rangeKey = 'portfolio-intelligence-range';

function readRange(): DateRange {
  try {
    const data = JSON.parse(sessionStorage.getItem(rangeKey) ?? '{}') as Partial<DateRange>;
    if (data.range && ranges.some(([value]) => value === data.range)) {
      if (data.range !== 'custom') return { range: data.range };
      const days = (istStart(data.to ?? '') - istStart(data.from ?? '')) / dayMs;
      if (days >= 0 && days < 90) return { range: 'custom', from: data.from, to: data.to };
    }
  } catch {
    // Storage is optional for workspace navigation.
  }
  return { range: '7d' };
}

function Brand() {
  return (
    <a href="#overview" className="intelligence-brand">
      <img src={analyticsFavicon} width="34" height="34" alt="" />
      <span>Portfolio Intelligence</span>
    </a>
  );
}

function Navigation({
  active,
  collapsed,
  onNavigate,
  onSignOut,
  signingOut,
}: {
  active: WorkspaceSection;
  collapsed?: boolean;
  onNavigate?: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  function link(item: (typeof navigation)[number]) {
    const { id, title, icon: Icon } = item;
    return (
      <a
        className="intelligence-nav-item"
        aria-current={active === id ? 'page' : undefined}
        aria-label={title}
        href={'#' + id}
        key={id}
        onClick={onNavigate}
      >
        <Icon size={18} aria-hidden="true" />
        <span>{title}</span>
        {collapsed && (
          <span className="intelligence-tooltip" aria-hidden="true">
            {title}
          </span>
        )}
      </a>
    );
  }
  return (
    <nav className="intelligence-nav" aria-label="Intelligence navigation">
      <div className="intelligence-nav-group">
        <p>Workspace</p>
        {navigation.slice(0, -2).map(link)}
      </div>
      <div className="intelligence-nav-group intelligence-nav-system">
        <p>System</p>
        {navigation.slice(-2).map(link)}
        <a className="intelligence-nav-item" href="/" aria-label="Back to Portfolio">
          <ArrowUpRight size={18} aria-hidden="true" />
          <span>Back to Portfolio</span>
          {collapsed && (
            <span className="intelligence-tooltip" aria-hidden="true">
              Back to Portfolio
            </span>
          )}
        </a>
        <button
          className="intelligence-nav-item"
          type="button"
          aria-label="Sign Out"
          disabled={signingOut}
          onClick={onSignOut}
        >
          <LogOut size={18} aria-hidden="true" />
          <span>Sign Out</span>
          {collapsed && (
            <span className="intelligence-tooltip" aria-hidden="true">
              Sign Out
            </span>
          )}
        </button>
      </div>
    </nav>
  );
}

function RangeControls({
  range,
  onChange,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
}) {
  const [custom, setCustom] = useState(range.range === 'custom');
  const [from, setFrom] = useState(range.from ?? '');
  const [to, setTo] = useState(range.to ?? '');
  const [today] = useState(() => istDate(Date.now()));
  const [error, setError] = useState('');
  return (
    <div className="intelligence-range">
      <CalendarDays size={16} aria-hidden="true" />
      <SelectField
        label="Date range (IST)"
        options={ranges}
        value={custom ? 'custom' : range.range}
        onChange={(value) => {
          setError('');
          if (value === 'custom') setCustom(true);
          else {
            setCustom(false);
            onChange({ range: value as Preset });
          }
        }}
      />
      {custom && (
        <form
          className="intelligence-custom-range"
          onSubmit={(event) => {
            event.preventDefault();
            if (istStart(to) - istStart(from) >= 90 * dayMs) {
              setError('Choose a date range of up to 90 days.');
              return;
            }
            setError('');
            onChange({ range: 'custom', from, to });
          }}
        >
          <label className="intelligence-field">
            <span>From</span>
            <input
              type="date"
              required
              value={from}
              max={to || today}
              onChange={(event) => setFrom(event.currentTarget.value)}
            />
          </label>
          <label className="intelligence-field">
            <span>Through</span>
            <input
              type="date"
              required
              value={to}
              min={from || undefined}
              max={today}
              onChange={(event) => setTo(event.currentTarget.value)}
            />
          </label>
          <button type="submit">Apply dates</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}

function Settings({
  props,
  update,
}: {
  props: SectionProps;
  update: (value: Partial<Preferences>) => void;
}) {
  const [revision, setRevision] = useState(0);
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
    </div>
  );
}

export default function Dashboard() {
  const [route, setRoute] = useState(getLocation);
  const [preferences, setPreferences] = useState(readPreferences);
  const [range, setRange] = useState(readRange);
  const [revision, setRevision] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState<{ section: WorkspaceSection; time: number }>();
  const { active } = route;
  const current = navigation.find((item) => item.id === active)!;

  useEffect(() => {
    const sync = () => setRoute(getLocation());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    try {
      document.documentElement.dataset.theme =
        localStorage.getItem('portfolio-theme') === 'light' ? 'light' : 'dark';
    } catch {
      document.documentElement.dataset.theme = 'dark';
    }
    const desktop = window.matchMedia('(min-width: 761px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setDrawer(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    } catch {
      /* Storage can be unavailable. */
    }
  }, [preferences]);

  useEffect(() => {
    try {
      sessionStorage.setItem(rangeKey, JSON.stringify(range));
    } catch {
      // Storage is optional for workspace navigation.
    }
  }, [range]);

  const update = (values: Partial<Preferences>) =>
    setPreferences((previous) => ({ ...previous, ...values }));
  const onUpdated = useCallback((time: number) => setUpdated({ section: active, time }), [active]);
  const props = { range, revision, preferences, onUpdated };
  const navigate = () => setDrawer(false);
  async function signOut() {
    setSigningOut(true);
    setError('');
    try {
      await post('logout');
      location.replace(analyticsPath);
    } catch (cause) {
      setError(errorMessage(cause));
      setSigningOut(false);
    }
  }
  const navProps = { active, onNavigate: navigate, onSignOut: () => void signOut(), signingOut };

  return (
    <div
      className={
        'analytics-dashboard intelligence-app' +
        (preferences.collapsed ? ' intelligence-collapsed' : '')
      }
    >
      <a
        className="intelligence-skip"
        href="#intelligence-main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('intelligence-main')?.focus();
        }}
      >
        Skip to workspace
      </a>
      <aside className="intelligence-sidebar">
        <div className="intelligence-sidebar-top">
          <Brand />
          <button
            className="intelligence-icon-button"
            type="button"
            aria-label={preferences.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!preferences.collapsed}
            onClick={() => update({ collapsed: !preferences.collapsed })}
          >
            {preferences.collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <Navigation {...navProps} collapsed={preferences.collapsed} />
      </aside>
      <div className="intelligence-mobile-top">
        <Brand />
        <button
          type="button"
          className="intelligence-icon-button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={drawer}
          onClick={() => setDrawer(true)}
        >
          <Menu size={22} />
        </button>
      </div>
      <main id="intelligence-main" className="analytics-shell intelligence-main" tabIndex={-1}>
        <header className="intelligence-header">
          <div className="intelligence-header-copy">
            <p className="intelligence-context">
              {active === 'settings' || active === 'system-health' ? 'System' : 'Workspace'}
            </p>
            <h1>{current.title}</h1>
            <p>{current.description}</p>
          </div>
          <div className="intelligence-header-tools">
            {active !== 'settings' && active !== 'system-health' && (
              <RangeControls range={range} onChange={setRange} />
            )}
            <button
              type="button"
              className="intelligence-header-action"
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={16} aria-hidden="true" /> Refresh
            </button>
            <div id="intelligence-export" />
          </div>
          <div className="intelligence-freshness">
            <Clock3 size={14} aria-hidden="true" />
            {updated?.section === active ? (
              <time dateTime={new Date(updated.time).toISOString()}>
                Updated {formatIst(updated.time)}
              </time>
            ) : (
              <span>Asia/Kolkata (IST)</span>
            )}
          </div>
        </header>
        {error && (
          <p className="analytics-state" role="alert">
            {error}
          </p>
        )}
        <Suspense fallback={<StateMessage loading />}>
          {active === 'overview' && <Overview {...props} />}
          {active === 'visitors' && <Visitors {...props} view={route.view ?? preferences.view} />}
          {active === 'engagement' && <Engagement {...props} />}
          {active === 'traffic' && <Traffic {...props} />}
          {active === 'campaigns' && <Campaigns {...props} />}
          {active === 'insights' && <Insights {...props} />}
          {active === 'system-health' && <Health {...props} tab={route.health} />}
          {active === 'settings' && <Settings props={props} update={update} />}
        </Suspense>
      </main>
      {drawer && (
        <PortfolioDialog
          titleId="intelligence-drawer-title"
          className="intelligence-modal intelligence-drawer"
          onClose={navigate}
        >
          <header className="case-study-header intelligence-modal-header">
            <h2 id="intelligence-drawer-title">
              <BarChart3 size={19} aria-hidden="true" /> Portfolio Intelligence
            </h2>
            <DialogCloseButton label="Close navigation" onClose={navigate} />
          </header>
          <div className="intelligence-modal-body">
            <Navigation {...navProps} />
            {error && (
              <p className="analytics-state" role="alert">
                {error}
              </p>
            )}
          </div>
        </PortfolioDialog>
      )}
    </div>
  );
}
