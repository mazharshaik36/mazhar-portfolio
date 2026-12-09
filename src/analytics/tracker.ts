import {
  analyticsApi,
  consentCookie,
  dayMs,
  maxBatch,
  ownerCookie,
  referrers,
  sessionIdleMs,
  trackingAllowed,
  utmCampaigns,
  utmContents,
  utmMedia,
  utmSources,
} from '../../shared/analytics';
import type { CapturedEvent, EventType, Project, TrackingPolicy } from '../../shared/analytics';

type Section = CapturedEvent['section'];
type Attribution = {
  landing: Section;
  referring: 'direct' | 'internal' | 'external';
  referrer?: keyof typeof referrers;
  utmSource?: (typeof utmSources)[number];
  utmMedium?: (typeof utmMedia)[number];
  utmCampaign?: (typeof utmCampaigns)[number];
  utmContent?: (typeof utmContents)[number];
  campaignId?: string;
};
type Identity = { id: string; seen: number };
type Visit = { visitor: string; session: string } & Attribution;
type Batch = { visit: Visit; events: CapturedEvent[]; retried?: boolean };

const visitorKey = 'portfolio.analytics.visitor';
const sessionKey = 'portfolio.analytics.session';
const trackUrl = `${analyticsApi}?action=track`;
const gpc = () =>
  (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
function cookie(name: string) {
  try {
    const entry = document.cookie
      .split(';')
      .find((value) => value.trimStart().startsWith(`${name}=`));
    return entry?.trim().slice(name.length + 1) ?? '';
  } catch {
    return 'unavailable';
  }
}

let initialized = false;
let policy: TrackingPolicy | undefined;
let requestedPolicy = false;
let temporaryOptOut = false;
let section: Section = 'overview';
let project: Project | undefined;
let previousSection: Section | undefined;
let previousProject: Project | undefined;
let attribution: Attribution;
let visit: Visit | undefined;
let visibleSince: number | undefined;
let lastActivity = 0;
let remainder = 0;
let heartbeat: number | undefined;
let scheduled: number | undefined;
let inFlight: AbortController | undefined;
const pending: Batch[] = [];

const privacyListeners = new Set<() => void>();

export function privacyChoice() {
  const preference = cookie(consentCookie);
  if (
    import.meta.env.DEV ||
    navigator.webdriver ||
    gpc() ||
    cookie(ownerCookie) === 'yes' ||
    preference === 'unavailable' ||
    policy === 'disabled' ||
    policy === 'excluded'
  )
    return 'blocked';
  if (temporaryOptOut || preference === 'no') return 'opted-out';
  if (!policy) return 'checking';
  return trackingAllowed(policy, preference) ? 'enabled' : 'consent-required';
}

export function subscribePrivacy(listener: () => void) {
  privacyListeners.add(listener);
  window.addEventListener('pageshow', listener);
  window.addEventListener('storage', listener);
  return () => {
    privacyListeners.delete(listener);
    window.removeEventListener('pageshow', listener);
    window.removeEventListener('storage', listener);
  };
}

function notifyPrivacy() {
  for (const listener of privacyListeners) listener();
}

export function setPrivacyChoice(enabled: boolean) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  try {
    document.cookie = `${consentCookie}=${enabled ? 'yes' : 'no'}; Path=/; Max-Age=31536000; SameSite=Strict${secure}`;
  } catch {
    // A browser that prevents saving the choice can still opt out for this page.
  }
  temporaryOptOut = !enabled && cookie(consentCookie) !== 'no';
  if (enabled) start();
  else stop();
  notifyPrivacy();
}

function allowed() {
  return location.pathname === '/' && privacyChoice() === 'enabled';
}

async function checkPolicy(): Promise<TrackingPolicy> {
  try {
    const response = await fetch(`${analyticsApi}?action=policy`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });
    if (response.ok) {
      const result = (await response.json()) as { policy?: TrackingPolicy } | null;
      if (
        result?.policy === 'default-on' ||
        result?.policy === 'consent-required' ||
        result?.policy === 'excluded'
      )
        return result.policy;
    }
  } catch {
    // The portfolio works normally if the policy request fails.
  }
  return 'disabled';
}

export function resolvePrivacyChoice() {
  if (requestedPolicy || privacyChoice() !== 'checking') return;
  requestedPolicy = true;
  void checkPolicy().then((result) => {
    policy = result;
    activate();
    notifyPrivacy();
  });
}

function start() {
  if (allowed()) activate();
  else resolvePrivacyChoice();
}

function known<T extends string>(values: readonly T[], candidate?: string | null) {
  return values.find((value) => value === candidate?.toLowerCase());
}

function captureAttribution(landing: Section): Attribution {
  const params = new URLSearchParams(location.search);
  const candidate = params.get('utm_id')?.toLowerCase();
  let referring: Attribution['referring'] = 'direct';
  let referrer: Attribution['referrer'];
  if (document.referrer) {
    try {
      const url = new URL(document.referrer);
      referring = url.origin === location.origin ? 'internal' : 'external';
      if (referring === 'external') {
        const host = url.hostname.toLowerCase();
        referrer = (Object.keys(referrers) as (keyof typeof referrers)[]).find(
          (domain) => host === domain || host.endsWith('.' + domain)
        );
        if (!referrer && /^www\.google\.(?:co\.(?:in|uk|jp|au)|de|fr|ca|in)$/.test(host))
          referrer = 'google.com';
      }
    } catch {
      referring = 'internal';
    }
  }
  return {
    landing,
    referring,
    referrer,
    utmSource: known(utmSources, params.get('utm_source')),
    utmMedium: known(utmMedia, params.get('utm_medium')),
    utmCampaign: known(utmCampaigns, params.get('utm_campaign')),
    utmContent: known(utmContents, params.get('utm_content')),
    campaignId:
      candidate &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(candidate)
        ? candidate
        : undefined,
  };
}

function readIdentity(storage: Storage, key: string, now: number, ttl: number): Identity | null {
  try {
    const identity = JSON.parse(storage.getItem(key) ?? 'null') as Identity | null;
    if (
      identity &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(identity.id) &&
      Number.isFinite(identity.seen) &&
      identity.seen <= now &&
      now - identity.seen < ttl
    )
      return identity;
  } catch {
    // Old or inaccessible storage is treated as an empty identity.
  }
  return null;
}

function remember(now: number) {
  if (!visit) return;
  lastActivity = now;
  localStorage.setItem(visitorKey, JSON.stringify({ id: visit.visitor, seen: now }));
  sessionStorage.setItem(
    sessionKey,
    JSON.stringify({
      id: visit.session,
      seen: now,
      attribution: {
        landing: visit.landing,
        referring: visit.referring,
        referrer: visit.referrer,
        utmSource: visit.utmSource,
        utmMedium: visit.utmMedium,
        utmCampaign: visit.utmCampaign,
        utmContent: visit.utmContent,
        campaignId: visit.campaignId,
      },
    })
  );
}

function payload(batch: Batch) {
  return JSON.stringify({ ...batch.visit, events: batch.events });
}

function schedule(delay = 1800) {
  if (scheduled !== undefined) window.clearTimeout(scheduled);
  scheduled = window.setTimeout(() => {
    scheduled = undefined;
    void flush();
  }, delay);
}

async function flush() {
  if (inFlight || !allowed()) return;
  const batch = pending.shift();
  if (!batch) return;
  const controller = new AbortController();
  inFlight = controller;
  let retry = false;
  try {
    const response = await fetch(trackUrl, {
      method: 'POST',
      body: payload(batch),
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    });
    retry = response.status >= 500;
  } catch {
    retry = !controller.signal.aborted;
  } finally {
    inFlight = undefined;
    if (retry && !batch.retried && allowed()) {
      batch.retried = true;
      pending.unshift(batch);
      schedule(3500);
    } else if (pending.length && allowed()) {
      schedule(0);
    }
  }
}

function enqueue(
  type: EventType,
  details: Pick<CapturedEvent, 'project' | 'seconds'> = {},
  immediate = false,
  eventSection = section
) {
  if (!visit) return;
  let batch = pending.at(-1);
  // Combine only unsent deltas. An ID that may already exist in Redis keeps its original value.
  const previous = batch?.visit === visit && !batch.retried ? batch.events.at(-1) : undefined;
  if (
    type === 'engagement' &&
    previous?.type === 'engagement' &&
    previous.section === eventSection
  ) {
    const seconds = (previous.seconds ?? 0) + (details.seconds ?? 0);
    if (seconds <= 75) {
      previous.seconds = seconds;
      return;
    }
  }
  if (batch?.visit !== visit || batch.events.length >= maxBatch) {
    if (pending.length >= 5) return;
    batch = { visit, events: [] };
    pending.push(batch);
  }
  batch.events.push({ id: crypto.randomUUID(), type, section: eventSection, ...details });
  if (immediate || batch.events.length >= maxBatch) schedule(0);
  else if (scheduled === undefined) schedule();
}

function viewLocation() {
  if (section !== previousSection) {
    enqueue('section_viewed');
    previousSection = section;
  }
  if (project && project !== previousProject) enqueue('project_viewed', { project });
  previousProject = project;
}

function activate() {
  if (
    !initialized ||
    !allowed() ||
    document.visibilityState !== 'visible' ||
    visibleSince !== undefined
  )
    return;
  try {
    const now = Date.now();
    if (!visit || now - lastActivity >= sessionIdleMs) {
      const entrySection = visit ? section : attribution.landing;
      const existing = readIdentity(sessionStorage, sessionKey, now, sessionIdleMs);
      const visitor = readIdentity(localStorage, visitorKey, now, 90 * dayMs);
      const savedAttribution = existing
        ? (JSON.parse(sessionStorage.getItem(sessionKey) ?? '{}') as { attribution?: Attribution })
            .attribution
        : undefined;
      visit = {
        ...(savedAttribution ?? attribution),
        visitor: visitor?.id ?? crypto.randomUUID(),
        session: existing?.id ?? crypto.randomUUID(),
      };
      remember(now);
      previousSection = undefined;
      previousProject = undefined;
      remainder = 0;
      if (!existing) enqueue('session_started', {}, true, entrySection);
      enqueue('page_view', {}, true, entrySection);
    }
    visibleSince = performance.now();
    viewLocation();
    heartbeat = window.setInterval(checkpoint, 60_000);
  } catch {
    visit = undefined;
    visibleSince = undefined;
  }
}

function checkpoint() {
  if (!allowed() || visibleSince === undefined) return;
  const now = performance.now();
  const elapsed = Math.min(75_000, Math.max(0, now - visibleSince)) + remainder;
  visibleSince = now;
  const seconds = Math.min(75, Math.floor(elapsed / 1000));
  remainder = elapsed % 1000;
  if (seconds) enqueue('engagement', { seconds });
  try {
    remember(Date.now());
  } catch {
    // Storage access can change while the document is open.
  }
}

function pause() {
  checkpoint();
  visibleSince = undefined;
  window.clearInterval(heartbeat);
  void flush();
}

function stop() {
  visibleSince = undefined;
  visit = undefined;
  window.clearInterval(heartbeat);
  window.clearTimeout(scheduled);
  scheduled = undefined;
  inFlight?.abort();
  pending.length = 0;
  try {
    localStorage.removeItem(visitorKey);
    sessionStorage.removeItem(sessionKey);
  } catch {
    // Analytics stays disabled if storage is unavailable.
  }
}

function flushOnExit() {
  pause();
  if (!allowed()) return;
  while (pending.length) {
    const batch = pending[0];
    if (!navigator.sendBeacon?.(trackUrl, new Blob([payload(batch)], { type: 'application/json' })))
      return;
    pending.shift();
  }
}

const clickEvents = new Set<EventType>([
  'resume_download_click',
  'email_clicked',
  'linkedin_clicked',
  'github_clicked',
]);

function trackLink(event: MouseEvent) {
  if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
  const link =
    event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>('a[data-analytics]')
      : null;
  const type = link?.dataset.analytics as EventType | undefined;
  if (type && clickEvents.has(type)) track(type);
}

export function updateAnalyticsLocation(nextSection: Section, nextProject?: Project) {
  section = nextSection;
  project = nextProject;
  if (!initialized) {
    attribution = captureAttribution(section);
    initialized = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (!allowed() && visit) stop();
        start();
      } else pause();
    });
    window.addEventListener('pagehide', flushOnExit);
    window.addEventListener('pageshow', start);
    window.addEventListener('storage', () => {
      if (!allowed() && visit) stop();
    });
    document.addEventListener('click', trackLink);
    document.addEventListener('auxclick', trackLink);
    start();
  }
  if (visibleSince !== undefined && allowed()) viewLocation();
}

export function track(type: EventType, details?: Pick<CapturedEvent, 'project'>) {
  if (visibleSince !== undefined && allowed()) enqueue(type, details);
}
