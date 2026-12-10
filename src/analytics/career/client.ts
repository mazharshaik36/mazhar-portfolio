import { useEffect, useState } from 'react';
import type { Application, AssessmentSummary, Reminder, Source } from '../../../shared/career';
import type { Campaign } from '../../../shared/intelligence';
import { errorMessage, post, request } from '../client';

export type CareerContext = {
  timezone: string;
  source: Source;
  followUpDays: number;
  campaigns: Campaign[];
  assessments: AssessmentSummary[];
  applications: Pick<Application, 'id' | 'company' | 'title' | 'revision'>[];
  updatedAt: number;
};
type Entry = { data: unknown; until: number };
type Pending = { users: number; controller: AbortController; promise: Promise<unknown> };
const cache = new Map<string, Entry>();
const pending = new Map<string, Pending>();
const sessionEnd = Number(
  document.querySelector('meta[name="analytics-session-ms"]')?.getAttribute('content')
);
let generation = 0;

function clear() {
  generation++;
  cache.clear();
  for (const item of pending.values()) item.controller.abort();
  pending.clear();
}
window.addEventListener('portfolio-analytics-cache-clear', clear);

async function load(key: string, action: string, query: string, signal: AbortSignal) {
  const remembered = cache.get(key);
  if (remembered && remembered.until > performance.now()) return remembered.data;
  let entry = pending.get(key);
  if (!entry || entry.controller.signal.aborted) {
    const controller = new AbortController();
    const origin = generation;
    const promise = request(action, new URLSearchParams(query), { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        if (origin === generation && !controller.signal.aborted && performance.now() < sessionEnd) {
          cache.delete(key);
          cache.set(key, { data, until: Math.min(sessionEnd, performance.now() + 12_000) });
          if (cache.size > 8) cache.delete(cache.keys().next().value!);
        }
        return data;
      })
      .finally(() => {
        if (pending.get(key)?.controller === controller) pending.delete(key);
      });
    entry = { controller, users: 0, promise };
    pending.set(key, entry);
  }
  const selected = entry;
  selected.users++;
  const release = () => {
    selected.users--;
    queueMicrotask(() => {
      if (selected.users === 0) selected.controller.abort();
    });
  };
  signal.addEventListener('abort', release, { once: true });
  return selected.promise.finally(() => signal.removeEventListener('abort', release));
}

export function useCareer<T extends { updatedAt: number }>(
  action: string | null,
  params?: URLSearchParams,
  revision: string | number = 0,
  onUpdated?: (time: number) => void
) {
  const query = params?.toString() ?? '';
  const key = `${generation}:${revision}:${action}?${query}`;
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>();
  const current = state?.key === key ? state : undefined;
  const time = current?.data?.updatedAt;
  useEffect(() => {
    if (!action) return;
    const controller = new AbortController();
    void load(key, action, query, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ key, data: data as T });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ key, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [action, key, query]);
  useEffect(() => {
    if (time !== undefined) onUpdated?.(time);
  }, [time, onUpdated]);
  return { data: current?.data, error: current?.error, loading: Boolean(action && !current) };
}

export async function careerWrite<T = unknown>(input: object, signal?: AbortSignal): Promise<T> {
  const response = await post('career-write', input, undefined, signal);
  clear();
  return response.json();
}

export async function exportApplications(params = new URLSearchParams({ archive: 'all' })) {
  const response = await request('career-export', params);
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'career-applications.csv';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function updateReminder(
  row: Reminder,
  change: { completed?: boolean; snoozedUntil?: string | null }
) {
  return careerWrite<Reminder>({
    operation: 'reminder',
    id: row.id,
    revision: row.revision,
    fields: {
      type: row.type,
      title: row.title,
      applicationId: row.applicationId,
      dueAt: row.dueAt,
      dateOnly: row.dateOnly,
      snoozedUntil: row.snoozedUntil,
      completed: row.completedAt !== null,
      ...change,
    },
  });
}
