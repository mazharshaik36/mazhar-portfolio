import { useEffect, useRef, useState } from 'react';
import { analyticsApi, analyticsPath, istDate } from '../../shared/analytics';
import type { Preset } from '../../shared/analytics';
import type { PageOf } from '../../shared/intelligence';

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
    location.replace(analyticsPath);
    throw new Error('Your session has expired.');
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'Intelligence is temporarily unavailable.');
  }
  return response;
}

export function post(
  action: string,
  body?: object,
  params?: URLSearchParams,
  signal?: AbortSignal
) {
  return request(action, params, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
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
  const scope = action + '?' + query;
  const key = JSON.stringify([scope, revision, cycle]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    if (lastRevision.current !== revision && (action === 'report' || action === 'campaigns'))
      params.set('fresh', '1');
    lastRevision.current = revision;
    running.current = true;
    request(action, params, { signal: controller.signal })
      .then((response) => response.json() as Promise<T>)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, scope, data });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setResult({ key, scope, error: errorMessage(cause) });
      })
      .finally(() => {
        if (!controller.signal.aborted) running.current = false;
      });
    return () => {
      controller.abort();
      running.current = false;
    };
  }, [action, query, key, scope, revision]);

  useEffect(() => {
    if (!poll) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !running.current)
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
