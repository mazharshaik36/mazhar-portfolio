import { isIP } from 'node:net';
import {
  analyticsFavicon,
  analyticsPath,
  analyticsTitle,
  consentCookie,
  dayMs,
  defaultActivityPageSize,
  maxActivityPageSize,
  trackingAllowed,
} from '../../shared/analytics.ts';
import type { TrackingPolicy } from '../../shared/analytics.ts';
import {
  adminCookie,
  authSeconds,
  checkSession,
  cookieValue,
  digest,
  issueSession,
  ownerExcluded,
  ownerPreference,
  sameOrigin,
  sessionCookieName,
} from './auth.ts';
import {
  batchSchema,
  describeAgent,
  geolocation,
  isRobot,
  parseFilters,
  parsePagination,
  readBody,
  trafficSource,
  visitorCountry,
} from './input.ts';
import { validPasswordHash, verifyPassword } from './password.ts';
import { activityPage, csv, numberedActivityPage, summarize } from './report.ts';
import { campaignRecords, campaignsCsv, mutateCampaign } from './campaigns.ts';
import { cachedReport, normalizedReportKey, paginate, sessionRecords } from './intelligence.ts';
import { defaultInsightMinimum, generateInsights } from './insights.ts';
import type { AnalyticsStore } from './store.ts';
import { markRequest, operationSpan, syncSpan } from '../observability/instrument.ts';

type Configuration = {
  passwordHash: string;
  secret: string;
  enabled: boolean;
  deployed: boolean;
  retentionDays: number;
  insightMinimum?: number;
};

const careerActions = [
  'career-overview',
  'career-applications',
  'career-application',
  'career-context',
  'career-engagement',
  'career-conversions',
  'career-assessments',
  'career-assessment',
  'career-followups',
  'career-settings',
  'career-export',
  'career-write',
] as const;
type CareerAction = (typeof careerActions)[number];
type CareerResult = { data: unknown } | { csv: string } | { error: string; status: number };

type Dependencies = {
  config: Configuration;
  store: (signal: AbortSignal) => AnalyticsStore;
  shell: (sessionMs: number) => Promise<string>;
  now?: () => number;
  probe?: (signal: AbortSignal) => AnalyticsStore;
  career?: (
    action: CareerAction,
    context: {
      params: URLSearchParams;
      body: unknown;
      now: number;
      signal: AbortSignal;
      store: AnalyticsStore;
      retentionDays: number;
    }
  ) => Promise<CareerResult>;
  health?: (request: Request, action: 'health' | 'health-write', now: number) => Promise<Response>;
};

const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  Vary: 'Cookie',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function reply(body: string | null, status: number, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers: { ...privateHeaders, ...headers } });
}

function json(body: unknown, status = 200) {
  return syncSpan('response-serialization', () =>
    reply(JSON.stringify(body), status, { 'Content-Type': 'application/json; charset=utf-8' })
  );
}

function error(message: string, status: number) {
  return json({ error: message }, status);
}

function html(markup: string, status = 200) {
  return reply(markup, status, { 'Content-Type': 'text/html; charset=utf-8' });
}

const analyticsHead = `<title>${analyticsTitle}</title>
<link rel="icon" type="image/svg+xml" sizes="any" href="${analyticsFavicon}">`;

function loginPage(message = '', unavailable = false) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
${analyticsHead}
<style>
:root{color-scheme:dark;font:16px system-ui,sans-serif;background:#080b12;color:#f3f5fa}
body{margin:0;padding:24px;min-height:100svh;box-sizing:border-box;display:grid;place-items:center}
main{box-sizing:border-box;width:min(100%,440px);background:#111827;border:1px solid #2b3549;border-radius:24px;padding:clamp(22px,6vw,40px)}
h1{display:flex;align-items:center;gap:12px;margin:0 0 24px;font-size:clamp(24px,6vw,32px)}
h1 img{flex:none}
form{display:grid;gap:12px}
p{line-height:1.5;color:#c0c8d8}
input,button{font:inherit;padding:12px;border-radius:10px;width:100%;box-sizing:border-box}
input{background:#080b12;color:#f3f5fa;border:1px solid #566581}
button{background:#a7baff;color:#0a1230;border:0;font-weight:700;cursor:pointer}
a{color:#afc2ff;display:inline-block;margin-top:24px}
:focus-visible{outline:3px solid #a7baff;outline-offset:3px}
</style></head><body><main><h1><img src="${analyticsFavicon}" alt="" width="40" height="40"> Portfolio Intelligence</h1>
${message ? `<p role="alert">${message}</p>` : ''}
${
  unavailable
    ? ''
    : `<form action="${analyticsPath}" method="post"><label for="password">Admin password</label>
<input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required>
<button type="submit">Sign in</button></form>`
}
<a href="/">Back to portfolio</a></main></body></html>`;
}

export function dashboardShell(index: string, sessionMs: number) {
  const assets = index.match(
    /<(?:script type="module" crossorigin src="\/assets\/[^"]+"><\/script|link rel="(?:stylesheet|modulepreload)" crossorigin href="\/assets\/[^"]+")>/g
  );
  if (!assets?.some((tag) => tag.startsWith('<script'))) throw new Error('Missing built assets');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#080b12">
<meta name="analytics-session-ms" content="${sessionMs}">
${analyticsHead}${assets.join('')}
</head><body><div id="root"></div></body></html>`;
}

class InvalidBody extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function textBody(request: Request, limit: number) {
  const text = await readBody(request, limit).catch(() => {
    throw new InvalidBody(400, 'Invalid request body.');
  });
  if (text === undefined) throw new InvalidBody(413, 'Request too large.');
  return text;
}

function mediaType(request: Request) {
  return request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
}

async function jsonBody(request: Request, limit: number): Promise<unknown> {
  if (mediaType(request) !== 'application/json') throw new InvalidBody(415, 'Expected JSON.');
  const text = await textBody(request, limit);
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidBody(400, 'Invalid JSON.');
  }
}

export function analyticsConfig(env: NodeJS.ProcessEnv): Configuration {
  const raw = env.ANALYTICS_RETENTION_DAYS;
  const retentionDays = raw && /^(?:[1-9]|[1-8][0-9]|90)$/.test(raw) ? Number(raw) : 90;
  const sample = Number(env.ANALYTICS_INSIGHT_MIN_SESSIONS);
  return {
    passwordHash: env.ANALYTICS_ADMIN_PASSWORD_HASH ?? '',
    secret: env.ANALYTICS_SESSION_SECRET ?? '',
    deployed: env.VERCEL === '1',
    enabled:
      env.VERCEL === '1' &&
      env.VERCEL_ENV === 'production' &&
      env.ANALYTICS_ENABLED?.trim().toLowerCase() !== 'false' &&
      Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
    retentionDays,
    insightMinimum:
      Number.isInteger(sample) && sample >= 10 && sample <= 500 ? sample : defaultInsightMinimum,
  };
}

const defaultOnCountries = new Set(['AU', 'NZ', 'US']);
// India's DPDP consent provisions take effect 18 months after the 13 Nov 2025 Gazette.
const indiaConsentStarts = Date.parse('2027-05-13T00:00:00+05:30');

function trackingPolicy(
  request: Request,
  enabled: boolean,
  deployed: boolean,
  admin: boolean,
  now: number
): TrackingPolicy {
  if (!enabled) return 'disabled';
  if (
    admin ||
    ownerExcluded(request) ||
    request.headers.get('sec-gpc') === '1' ||
    isRobot(request)
  ) {
    return 'excluded';
  }
  const country = visitorCountry(request, deployed);
  return country &&
    (defaultOnCountries.has(country) || (country === 'IN' && now < indiaConsentStarts))
    ? 'default-on'
    : 'consent-required';
}

export function analyticsHandler({
  config,
  store: connect,
  shell,
  probe,
  health,
  career,
  now: clock = Date.now,
}: Dependencies) {
  const configured = /^[a-f0-9]{64}$/.test(config.secret) && validPasswordHash(config.passwordHash);

  return async function handle(request: Request) {
    const now = clock();
    const url = new URL(request.url);
    const page =
      url.pathname.replace(/\/$/, '') === analyticsPath ||
      (url.searchParams.get('page') === '1' && !url.searchParams.has('action'));
    const action = page
      ? request.method === 'POST'
        ? 'login'
        : 'page'
      : url.searchParams.get('action');
    const careerAction = careerActions.find((name) => name === action);
    const secure = config.deployed || url.protocol === 'https:';
    const allowedMethod = [
      'login',
      'logout',
      'track',
      'preference',
      'probe',
      'campaign-write',
      'insights',
      'health-write',
      'career-write',
    ].includes(action ?? '')
      ? 'POST'
      : 'GET';
    if (request.method !== allowedMethod) {
      return reply(null, 405, { Allow: allowedMethod });
    }
    if (allowedMethod === 'POST' && !sameOrigin(request)) return error('Forbidden origin.', 403);
    if (url.search.length > 2048) return error('Invalid query.', 400);

    const token = cookieValue(request, sessionCookieName(secure));
    const sessionKey = configured
      ? syncSpan('authentication', () => checkSession(token, config.secret, now))
      : undefined;
    const address = config.deployed
      ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
      : undefined;
    const rateAddress = address && isIP(address) ? address : 'unknown';
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]);
    try {
      if (action === 'policy' || action === 'track') {
        const policy = trackingPolicy(
          request,
          config.enabled && configured,
          config.deployed,
          Boolean(sessionKey),
          now
        );
        if (action === 'policy') return json({ policy });
        if (!trackingAllowed(policy, cookieValue(request, consentCookie))) return reply(null, 204);
        const input = await jsonBody(request, 8192);
        const parsed = syncSpan('request-validation', () => batchSchema.safeParse(input));
        if (!parsed.success) return error('Invalid analytics event.', 400);
        const {
          events,
          visitor,
          session,
          landing,
          referrer,
          utmSource,
          utmMedium,
          utmCampaign,
          utmContent,
          campaignId,
        } = parsed.data;
        const store = connect(signal);
        const campaign = campaignId ? await store.campaign(campaignId) : null;
        const attributes = {
          visitor,
          session,
          landing,
          referrer,
          utmSource,
          utmMedium,
          utmCampaign,
          utmContent,
          campaignId: campaign?.id,
          source: trafficSource({ ...parsed.data, campaignId: campaign?.id }),
          timestamp: now,
          ...describeAgent(request.headers.get('user-agent') ?? ''),
          ...geolocation(request, config.deployed),
        };
        const written = await store.track(
          events.map(({ id, type, section, project, seconds }) => ({
            id,
            type,
            section,
            project,
            seconds,
            ...attributes,
          })),
          digest(config.secret, `rate-ingestion:${Math.floor(now / dayMs)}`, rateAddress),
          config.retentionDays
        );
        return written ? reply(null, 204) : reply(null, 429, { 'Retry-After': '60' });
      }

      if (action === 'login') {
        if (!configured) {
          markRequest('configuration');
          return page
            ? html(loginPage('Analytics is unavailable.', true), 503)
            : error('Analytics is unavailable.', 503);
        }
        const store = connect(signal);
        if (!(await store.allowLogin(digest(config.secret, 'rate-login', rateAddress)))) {
          return page
            ? html(loginPage('Too many sign-in attempts. Try again in 15 minutes.'), 429)
            : reply(JSON.stringify({ error: 'Too many sign-in attempts.' }), 429, {
                'Content-Type': 'application/json',
                'Retry-After': '900',
              });
        }
        const body =
          page && mediaType(request) === 'application/x-www-form-urlencoded'
            ? new URLSearchParams(await textBody(request, 2048)).get('password')
            : ((await jsonBody(request, 2048)) as { password?: unknown } | null)?.password;
        if (
          typeof body !== 'string' ||
          !(await operationSpan('authentication', () => verifyPassword(body, config.passwordHash)))
        ) {
          return page ? html(loginPage('Invalid password.'), 401) : error('Invalid password.', 401);
        }
        const session = issueSession(config.secret, now);
        await store.saveSession(session.key, authSeconds);
        if (sessionKey) await store.removeSession(sessionKey);
        const headers = { 'Set-Cookie': adminCookie(session.token, authSeconds, secure) };
        return page
          ? reply(null, 303, { ...headers, Location: analyticsPath })
          : reply(null, 204, headers);
      }

      if (
        !careerAction &&
        ![
          'page',
          'summary',
          'events',
          'export',
          'logout',
          'preference',
          'probe',
          'report',
          'sessions',
          'engaged',
          'settings',
          'campaigns',
          'campaign-export',
          'campaign-write',
          'insights',
          'health',
          'health-write',
        ].includes(action ?? '')
      ) {
        return error('Not found.', 404);
      }
      if (!configured && page) {
        markRequest('configuration');
        return html(loginPage('Analytics is unavailable.', true), 503);
      }
      const store = sessionKey ? connect(signal) : undefined;
      if (
        !sessionKey ||
        !store ||
        !(await operationSpan('authentication', () => store.hasSession(sessionKey)))
      ) {
        return page ? html(loginPage(), 401) : error('Authentication required.', 401);
      }
      if (action === 'page') return html(await shell(Number(token.split('.')[1]) * 1000 - now));
      if (careerAction) {
        if (!career) return error('Career Intelligence is unavailable.', 503);
        const body = careerAction === 'career-write' ? await jsonBody(request, 32_000) : null;
        const result = await career(careerAction, {
          params: url.searchParams,
          body,
          now,
          signal,
          store,
          retentionDays: config.retentionDays,
        });
        if ('error' in result) return error(result.error, result.status);
        if ('csv' in result)
          return reply(result.csv, 200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="career-applications.csv"',
          });
        return json(result.data);
      }
      if (action === 'health' || action === 'health-write') {
        return health
          ? await health(request, action, now)
          : error('System Health is unavailable.', 503);
      }
      if (action === 'logout') {
        await store.removeSession(sessionKey);
        return reply(null, 204, { 'Set-Cookie': adminCookie('', 0, secure) });
      }
      if (action === 'preference') {
        const body = (await jsonBody(request, 256)) as { excluded?: unknown } | null;
        if (typeof body?.excluded !== 'boolean') return error('Invalid browser preference.', 400);
        return reply(null, 204, { 'Set-Cookie': ownerPreference(body.excluded, secure) });
      }
      const flags = {
        retentionDays: config.retentionDays,
        trackingEnabled: config.enabled,
        excluded: ownerExcluded(request),
      };
      if (action === 'settings') return json({ ...flags, updatedAt: now });
      if (action === 'campaign-write') {
        const result = await mutateCampaign(store, await jsonBody(request, 4096), now);
        return 'error' in result ? error(result.error, result.status) : json(result.record);
      }

      if (action === 'probe') {
        if (!probe || !config.enabled) return error('The analytics probe is unavailable.', 503);
        const synthetic = probe(signal);
        const id = crypto.randomUUID();
        const session = crypto.randomUUID();
        const batch = batchSchema.parse({
          visitor: crypto.randomUUID(),
          session,
          landing: 'overview',
          referring: 'direct',
          events: [{ id, type: 'page_view', section: 'overview' }],
        });
        const { visitor, landing, events } = batch;
        const row = {
          ...events[0],
          id,
          type: 'page_view',
          section: 'overview',
          visitor,
          session,
          landing: landing ?? 'overview',
          device: 'Unknown',
          source: trafficSource(batch),
          timestamp: now,
        } as const;
        if (!(await synthetic.track([row], 'synthetic', 1)))
          return error('The analytics probe is rate limited.', 429);
        for await (const { event } of synthetic.read({ start: now, end: now + 1, session })) {
          if (event.id === id && event.timestamp === now) return json({ id, timestamp: now });
        }
        return error('The isolated event could not be verified.', 503);
      }

      const params = url.searchParams;
      const reporting = [
        'report',
        'sessions',
        'engaged',
        'campaigns',
        'campaign-export',
        'insights',
      ].includes(action ?? '');
      const numbered = action === 'events' && !params.has('session') && !params.has('cursor');
      const usesPagination =
        numbered || ['sessions', 'engaged', 'campaigns'].includes(action ?? '');
      const pagination = usesPagination
        ? parsePagination(params, defaultActivityPageSize, maxActivityPageSize)
        : undefined;
      if (
        (usesPagination && !pagination) ||
        (action === 'events' && !numbered && (params.has('page') || params.has('pageSize')))
      ) {
        return error('Invalid pagination parameters.', 400);
      }
      const asOf = params.has('asOf') ? Number(params.get('asOf')) : now;
      const snapshotLifetime = usesPagination ? 90 * dayMs : 3_600_000;
      if (!Number.isSafeInteger(asOf) || asOf > now || now - asOf > snapshotLifetime) {
        return error('This result has expired. Refresh the dashboard to continue.', 400);
      }
      const filters = parseFilters(
        params,
        reporting && !['sessions', 'engaged', 'campaigns'].includes(action ?? '') ? now : asOf
      );
      if (!filters) return error('Choose a valid date range of up to 90 days.', 400);
      if (pagination && (action === 'sessions' || action === 'engaged')) {
        let rows = await sessionRecords(store, filters, now - config.retentionDays * dayMs);
        if (action === 'engaged')
          rows = rows.filter((row) => row.score >= 30).sort((a, b) => b.score - a.score);
        const result = paginate(rows, pagination.page, pagination.pageSize, asOf);
        if (result.records.some((row) => row.campaignId)) {
          const campaigns = new Map(
            (await store.listCampaigns()).map((campaign) => [campaign.id, campaign.name])
          );
          for (const row of result.records)
            if (row.campaignId) row.campaignName = campaigns.get(row.campaignId);
        }
        return json(result);
      }
      if (reporting) {
        const insightInput = action === 'insights' ? await jsonBody(request, 128) : null;
        if (
          action === 'insights' &&
          (typeof insightInput !== 'object' ||
            insightInput === null ||
            !('regenerate' in insightInput) ||
            Object.keys(insightInput).length !== 1 ||
            typeof insightInput.regenerate !== 'boolean')
        )
          return error('Invalid insights request.', 400);
        const campaignCatalog =
          action === 'campaigns' || action === 'campaign-export'
            ? store.listCampaigns()
            : undefined;
        const [report, catalog] = await Promise.all([
          operationSpan('analytics-aggregation', () =>
            cachedReport(store, filters, now, flags, {
              fresh: params.get('fresh') === '1' || (action === 'campaigns' && !params.has('asOf')),
              pinned: action === 'campaigns' && params.has('asOf'),
              campaignCatalog,
            })
          ),
          campaignCatalog,
        ]);
        if (action === 'report') return json(report);
        if (action === 'insights') {
          const result = await generateInsights(
            store,
            report,
            normalizedReportKey(filters),
            config.insightMinimum ?? defaultInsightMinimum,
            (insightInput as { regenerate: boolean }).regenerate,
            now,
            signal
          );
          if (result === 'pending')
            return error('An insight is already being generated for this period.', 409);
          if (result === 'limited')
            return error('Insights are rate limited. Try again later.', 429);
          return json(result);
        }
        const campaigns = campaignRecords(
          (catalog ?? []).filter((campaign) => campaign.createdAt <= asOf),
          report.campaignMetrics,
          params
        );
        if (!campaigns) return error('Invalid campaign filters.', 400);
        if (action === 'campaign-export')
          return reply(campaignsCsv(campaigns), 200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="portfolio-campaigns.csv"',
          });
        if (pagination)
          return json(paginate(campaigns, pagination.page, pagination.pageSize, asOf));
      }
      if (pagination && action === 'events') {
        return json(
          await numberedActivityPage(
            store,
            filters,
            now,
            config.retentionDays,
            pagination.page,
            pagination.pageSize
          )
        );
      }
      if (action === 'summary') {
        return json(
          await operationSpan('analytics-aggregation', () => summarize(store, filters, now, flags))
        );
      }
      const result = await activityPage(
        store,
        filters,
        now,
        config.retentionDays,
        action === 'export' ? 500 : filters.session ? 40 : defaultActivityPageSize
      );
      if (action === 'export') {
        return reply(csv(result.events, !filters.cursor), 200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="portfolio-analytics.csv"',
          'X-Analytics-Next': result.next ?? '',
          'X-Analytics-As-Of': String(asOf),
        });
      }
      return json({ ...result, asOf });
    } catch (cause) {
      if (cause instanceof InvalidBody) return error(cause.message, cause.status);
      console.error('Analytics service unavailable', { action });
      return page
        ? html(loginPage('Analytics is temporarily unavailable.', true), 503)
        : error('Analytics is temporarily unavailable.', 503);
    }
  };
}
