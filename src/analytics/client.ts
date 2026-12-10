import { useEffect, useRef, useState } from 'react';
import { analyticsApi, analyticsPath, istDate } from '../../shared/analytics';
import type { Preset } from '../../shared/analytics';
import type { IntelligenceReport, PageOf } from '../../shared/intelligence';

export type DateRange = { range: Preset; from?: string; to?: string };
export type VisitorsView = 'sessions' | 'events';
export type Preferences = {
  collapsed: boolean;
  auto: boolean;
  pageSize: number;
  view: VisitorsView;
};
export type WorkspaceSection =
  | 'overview'
  | 'visitors'
  | 'engagement'
  | 'traffic'
  | 'campaigns'
  | 'insights'
  | 'career-overview'
  | 'applications'
  | 'job-match'
  | 'conversions'
  | 'follow-ups'
  | 'system-health'
  | 'settings';
export type SectionProps = {
  range: DateRange;
  revision: number;
  preferences: Preferences;
  onUpdated: (time: number) => void;
};

export const defaults: Preferences = {
  collapsed: false,
  auto: false,
  pageSize: 10,
  view: 'sessions',
};
export const preferenceKey = 'portfolio-intelligence-preferences';
export const num = new Intl.NumberFormat('en-IN');
const countryNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

export function countryLabel(code?: string) {
  return code && code !== 'Unknown' ? (countryNames.of(code) ?? code) : 'Unknown';
}

export function readable(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function duration(seconds: number) {
  if (seconds < 60) return seconds + 's';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm ' + (seconds % 60) + 's';
  return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';
}

export function percent(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 }).format(
    value
  );
}

export function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Intelligence is temporarily unavailable.';
}

export function rangeQuery(range: DateRange) {
  const params = new URLSearchParams({ range: range.range });
  if (range.range === 'custom' && range.from && range.to) {
    params.set('from', range.from);
    params.set('to', range.to);
  }
  return params;
}

export async function request(action: string, params = new URLSearchParams(), init?: RequestInit) {
  const query = new URLSearchParams(params);
  query.set('action', action);
  const response = await fetch(analyticsApi + '?' + query, {
    ...init,
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (response.status === 401) {
    endAnalyticsSession();
    throw new Error('Your session has expired.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'Intelligence is temporarily unavailable.');
  }
  return response;
}

export async function post(
  action: string,
  body?: object,
  params?: URLSearchParams,
  signal?: AbortSignal
) {
  const response = await request(action, params, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (action === 'campaign-write' || action === 'preference') clearReportCache();
  return response;
}

const reportCache = new Map<string, { data: IntelligenceReport; until: number }>();
const pendingReports = new Map<
  string,
  { controller: AbortController; users: number; promise: Promise<IntelligenceReport> }
>();
const sessionLifetime = Number(
  document.querySelector('meta[name="analytics-session-ms"]')?.getAttribute('content')
);
let generation = 0;
let sessionEnded = false;
const sessionChannel =
  typeof BroadcastChannel === 'undefined'
    ? undefined
    : new BroadcastChannel('portfolio-intelligence-session');

export function clearReportCache() {
  generation++;
  reportCache.clear();
  window.dispatchEvent(new Event('portfolio-analytics-cache-clear'));
}

export function endAnalyticsSession(broadcast = true) {
  if (sessionEnded) return;
  sessionEnded = true;
  clearReportCache();
  for (const entry of pendingReports.values()) entry.controller.abort();
  if (broadcast) sessionChannel?.postMessage('logout');
  location.replace(analyticsPath);
}

sessionChannel?.addEventListener('message', (event) => {
  if (event.data === 'logout') endAnalyticsSession(false);
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) endAnalyticsSession(false);
});
if (sessionLifetime > 0) {
  window.setTimeout(
    () => endAnalyticsSession(false),
    Math.max(0, sessionLifetime - performance.now())
  );
}

function loadReport(params: URLSearchParams, signal: AbortSignal, reuse: boolean) {
  params.sort();
  const requestKey = generation + ':' + params.toString();
  const key = new URLSearchParams(params);
  key.delete('fresh');
  const cacheKey = key.toString();
  const cached = reportCache.get(cacheKey);
  if (reuse && cached && cached.until > performance.now() && !sessionEnded)
    return Promise.resolve(cached.data);
  let existing = pendingReports.get(requestKey);
  if (!existing || existing.controller.signal.aborted) {
    const controller = new AbortController();
    const origin = generation;
    const promise = Promise.resolve()
      .then(() => request('report', params, { signal: controller.signal }))
      .then((response) => response.json() as Promise<IntelligenceReport>)
      .then((data) => {
        const time = performance.now();
        if (origin === generation && !controller.signal.aborted && time < sessionLifetime) {
          reportCache.delete(cacheKey);
          reportCache.set(cacheKey, {
            data,
            until: Math.min(
              sessionLifetime,
              time + 15_000,
              time + Math.max(0, data.updatedAt + 30_000 - Date.now())
            ),
          });
          if (reportCache.size > 8) reportCache.delete(reportCache.keys().next().value!);
        }
        return data;
      })
      .finally(() => {
        if (pendingReports.get(requestKey)?.controller === controller)
          pendingReports.delete(requestKey);
      });
    existing = { controller, users: 0, promise };
    pendingReports.set(requestKey, existing);
  }
  const entry = existing;
  entry.users++;
  const release = () => {
    entry.users--;
    queueMicrotask(() => {
      if (entry.users === 0) entry.controller.abort();
    });
  };
  signal.addEventListener('abort', release, { once: true });
  return entry.promise.finally(() => signal.removeEventListener('abort', release));
}

export async function downloadCsv(action: 'export' | 'campaign-export' | 'health', query: string) {
  const params = new URLSearchParams(query);
  const parts = ['\uFEFF'];
  let next: string | null;
  do {
    const response = await request(action, params);
    parts.push(await response.text());
    next = response.headers.get('x-analytics-next');
    if (next) {
      params.set('cursor', next);
      params.set('asOf', response.headers.get('x-analytics-as-of') ?? '');
    }
  } while (next);
  const url = URL.createObjectURL(new Blob(parts, { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download =
    (action === 'export'
      ? 'portfolio-analytics-'
      : action === 'health'
        ? 'portfolio-operational-errors-'
        : 'portfolio-campaigns-') +
    istDate(Date.now()) +
    '.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function useResource<T>(action: string, query: string, revision: number, poll: boolean) {
  const [cycle, setCycle] = useState(0);
  const [result, setResult] = useState<{ key: string; scope: string; data?: T; error?: string }>();
  const running = useRef(false);
  const lastRevision = useRef(revision);
  const lastCycle = useRef(cycle);
  const retry = useRef({ count: 0, after: 0 });
  const scope = action + '?' + query;
  const key = JSON.stringify([scope, revision, cycle]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    const refreshed = lastRevision.current !== revision;
    const polling = lastCycle.current !== cycle;
    if (refreshed && (action === 'report' || action === 'campaigns')) params.set('fresh', '1');
    lastRevision.current = revision;
    lastCycle.current = cycle;
    running.current = true;
    const response =
      action === 'report'
        ? (loadReport(params, controller.signal, !refreshed && !polling) as Promise<T>)
        : request(action, params, { signal: controller.signal }).then(
            (response) => response.json() as Promise<T>
          );
    response
      .then((data) => {
        if (!controller.signal.aborted) {
          retry.current = { count: 0, after: 0 };
          setResult({ key, scope, data });
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          const count = Math.min(retry.current.count + 1, 3);
          retry.current = { count, after: Date.now() + 30_000 * 2 ** (count - 1) };
          setResult({ key, scope, error: errorMessage(cause) });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) running.current = false;
      });
    return () => {
      controller.abort();
      running.current = false;
    };
  }, [action, query, key, scope, revision, cycle]);

  useEffect(() => {
    if (!poll) return;
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        !running.current &&
        Date.now() >= retry.current.after
      )
        setCycle((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [poll]);
  return {
    data: result?.scope === scope ? result.data : undefined,
    error: result?.key === key ? result?.error : undefined,
    loading: result?.key !== key,
  };
}

export function useReport<T extends { updatedAt: number }>(
  action: string,
  props: SectionProps,
  auto = props.preferences.auto,
  query = rangeQuery(props.range).toString()
) {
  const resource = useResource<T>(action, query, props.revision, auto);
  const time = resource.data?.updatedAt;
  const { onUpdated } = props;
  useEffect(() => {
    if (time) onUpdated(time);
  }, [time, onUpdated]);
  return resource;
}

export function useNumbered<T>(
  action: string,
  query: string,
  props: SectionProps,
  defaultSize = props.preferences.pageSize,
  converter?: (value: unknown) => PageOf<T>,
  auto = props.preferences.auto,
  filterVersion = 0
) {
  const [size, setSize] = useState(defaultSize);
  const [selection, setSelection] = useState<{ scope: string; page: number; asOf?: number }>();
  const scope = JSON.stringify([action, query, size, filterVersion]);
  if (selection && selection.scope !== scope) setSelection(undefined);
  const chosen = selection?.scope === scope ? selection : undefined;
  const params = new URLSearchParams(query);
  params.set('page', String(chosen?.page ?? 1));
  params.set('pageSize', String(size));
  if (chosen?.asOf) params.set('asOf', String(chosen.asOf));
  const resource = useResource<unknown>(
    action,
    params.toString(),
    props.revision,
    auto && !chosen?.asOf
  );
  const data = resource.data
    ? converter
      ? converter(resource.data)
      : (resource.data as PageOf<T>)
    : undefined;
  const time = data?.asOf;
  const { onUpdated } = props;
  useEffect(() => {
    if (time) onUpdated(time);
  }, [time, onUpdated]);
  return {
    ...resource,
    data,
    size,
    go(page: number) {
      setSelection(page === 1 ? undefined : { scope, page, asOf: data?.asOf });
    },
    resize(pageSize: number) {
      setSize(pageSize);
      setSelection(undefined);
    },
  };
}
