import type { MonitorReceipt } from '../../shared/operations.ts';
import { sendTelegram } from './telegram.ts';
import { randomUUID } from 'node:crypto';
import { formatIst } from '../../shared/analytics.ts';
import { endpoints, serviceNames } from '../../shared/observability.ts';
import type {
  Alert,
  ExternalCheck,
  Incident,
  Service,
  Severity,
} from '../../shared/observability.ts';
import { checkInterval, hourMs } from './config.ts';
import type { ObserveConfig } from './config.ts';
import { coverage, dependencyStats, errorGroups, flatten, period } from './report.ts';
import type { Bucket, ObserveStore, State } from './store.ts';

export type Signal = {
  rule: string;
  service: Service;
  severity: Severity;
  issue: string;
  evidence: string;
  decision: 'bad' | 'good' | 'unknown';
  window: number;
  errorGroup?: string;
  trace?: { id: string; at: number };
};
const percent = (value: number) => (value * 100).toFixed(1) + '%';

export function evaluateSignals(
  buckets: Bucket[],
  checks: ExternalCheck[],
  config: ObserveConfig,
  now: number
): Signal[] {
  const windows = [
    Math.floor(now / hourMs) * hourMs - 2 * hourMs,
    Math.floor(now / hourMs) * hourMs - hourMs,
  ];
  const rows = windows.map((from) => flatten(buckets.filter(({ at }) => at === from)));
  const sampleWindow = windows[1];
  const signals: Signal[] = [];
  const signal = (
    rule: string,
    service: Service,
    severity: Severity,
    issue: string,
    rates: (number | null)[],
    limit: number,
    evidence: string
  ) => {
    signals.push({
      rule,
      service,
      severity,
      issue,
      evidence,
      window: sampleWindow,
      decision: rates.some((value) => value === null)
        ? 'unknown'
        : rates.every((value) => value >= limit)
          ? 'bad'
          : rates.every((value) => value < limit)
            ? 'good'
            : 'unknown',
    });
  };
  for (const endpoint of endpoints) {
    const stats = rows.map((data, index) =>
      period(
        data.filter(([key]) => {
          const [kind, surface, , , outcome] = key.split('|');
          return (
            kind === 'r' &&
            surface === endpoint &&
            outcome !== 'expected' &&
            outcome !== 'cancelled'
          );
        }),
        windows[index],
        windows[index] + hourMs
      )
    );
    const counts = stats.map(({ duration }) => duration.count);
    const rates = stats.map(({ failures }, index) =>
      counts[index] >= config.minRequests ? failures / counts[index] : null
    );
    const samples = counts.join(' and ') + ' eligible requests across the two closed hours.';
    signal(
      'api-error-rate:' + endpoint,
      endpoint,
      'critical',
      'Sustained API failure rate',
      rates,
      config.apiErrorRate,
      samples +
        ' Failure rates ' +
        rates.map((value) => (value === null ? 'unknown' : percent(value))).join(' and ') +
        ', with a threshold of ' +
        percent(config.apiErrorRate) +
        '.'
    );
    const sloGap = stats.map(({ availability }, index) =>
      availability === null || rates[index] === null || rates[index] >= config.apiErrorRate
        ? null
        : config.objective.apiSuccess - availability
    );
    signal(
      'api-slo:' + endpoint,
      endpoint,
      'warning',
      'API success objective warning',
      sloGap,
      Number.EPSILON,
      samples +
        ' Observed success ' +
        stats
          .map(({ availability }) => (availability === null ? 'unknown' : percent(availability)))
          .join(' and ') +
        ', against a target of ' +
        percent(config.objective.apiSuccess) +
        '.'
    );
    const target =
      endpoint === 'portfolio-ai' || endpoint === 'ai-insights'
        ? config.objective.aiP95
        : config.objective.nonAiP95;
    const values = stats.map(({ duration }) =>
      duration.count >= config.minRequests ? duration.p95 : null
    );
    signal(
      'api-latency:' + endpoint,
      endpoint,
      'warning',
      'Sustained p95 latency',
      values,
      target + 1,
      samples +
        ' Estimated p95 ' +
        values.map((value) => (value === null ? 'unknown' : value + ' ms')).join(' and ') +
        ', against a target of ' +
        target +
        ' ms.'
    );
  }
  const dependencies = rows.map((value) =>
    dependencyStats(value).filter(({ operation }) => operation !== 'cache-lookup')
  );
  const redis = dependencies.map((window) => {
    const rows = window.filter((item) => item.service === 'redis');
    const count = rows.reduce((sum, item) => sum + item.success + item.failures, 0);
    return count >= 5 ? rows.reduce((sum, item) => sum + item.failures, 0) / count : null;
  });
  signal(
    'redis-errors',
    'redis',
    'critical',
    'Sustained Redis operation failures',
    redis,
    config.redisErrorRate,
    'Two closed hours with at least five operations each. Failure threshold ' +
      percent(config.redisErrorRate) +
      '.'
  );
  const quotas = dependencies.map((window) => {
    const rows = window.filter((item) => item.service === 'gemini');
    const count = rows.reduce((sum, item) => sum + item.success + item.failures, 0);
    return count >= config.geminiQuotaCount
      ? rows.reduce((sum, item) => sum + item.quota, 0)
      : null;
  });
  signal(
    'gemini-quota',
    'gemini',
    'warning',
    'Gemini quota pressure',
    quotas,
    config.geminiQuotaCount,
    'At least ' + config.geminiQuotaCount + ' quota responses in each of two closed hours.'
  );
  const slot = Math.floor(now / checkInterval) * checkInterval;
  for (const target of ['frontend', 'public-health'] as const) {
    const critical = coverage(checks, target, slot - 2 * checkInterval, slot + checkInterval);
    const recovery = coverage(checks, target, slot - checkInterval, slot + checkInterval);
    signals.push({
      rule: 'external-' + target,
      service: target,
      severity: 'critical',
      issue: 'Consecutive external health check failures',
      evidence:
        'Three consecutive observed failures. Recovery requires two successive successful checks.',
      decision: critical.failed === 3 ? 'bad' : recovery.success === 2 ? 'good' : 'unknown',
      window: slot,
    });
  }
  const coverageSlo = [slot - 12 * checkInterval, slot].map((end) => {
    const samples = coverage(checks, 'frontend', end - 12 * checkInterval, end);
    return samples.missing <= 2 && samples.availability !== null && samples.failed < 3
      ? 1 - samples.availability
      : null;
  });
  signals.push({
    rule: 'frontend-slo',
    service: 'frontend',
    severity: 'warning',
    window: slot,
    issue: 'Frontend availability objective warning',
    evidence:
      'Two covered hourly check windows compared with the ' +
      percent(config.objective.checkedAvailability) +
      ' target.',
    decision: coverageSlo.some((value) => value === null)
      ? 'unknown'
      : coverageSlo.every((value) => value > 1 - config.objective.checkedAvailability)
        ? 'bad'
        : coverageSlo.every((value) => value <= 1 - config.objective.checkedAvailability)
          ? 'good'
          : 'unknown',
  });
  return signals;
}

export const isOpen = (incident: Incident) =>
  incident.status === 'open' || incident.status === 'acknowledged';
const queueAvailable = (config: ObserveConfig) => config.alertsEnabled && Boolean(config.telegram);

function queue(
  state: State,
  incident: Incident,
  kind: Alert['kind'],
  config: ObserveConfig,
  now: number
) {
  if (
    !queueAvailable(config) ||
    (incident.severity === 'warning' && state.settings.minimumSeverity === 'critical')
  )
    return;
  const id = incident.id + ':' + kind;
  if (state.alerts.some((item) => item.id === id)) return;
  if (
    kind === 'opened' &&
    state.alerts.some(
      (item) =>
        item.kind === 'opened' &&
        state.incidents.some(
          (event) => event.id === item.incident && event.rule === incident.rule
        ) &&
        now - item.at < state.settings.cooldownMinutes * 60_000
    )
  )
    return;
  if (kind === 'recovered' && !state.alerts.some((item) => item.id === incident.id + ':opened'))
    return;
  state.alerts.push({
    id,
    incident: incident.id,
    service: incident.service,
    severity: incident.severity,
    kind,
    at: now,
    status: 'pending',
    nextAt: now,
    attempts: 0,
  });
}

export function applySignals(state: State, signals: Signal[], config: ObserveConfig, now: number) {
  for (const signal of signals) {
    const related = state.incidents.filter((item) => item.rule === signal.rule);
    const legacy = state.incidents.find(
      (item) =>
        item.service === signal.service &&
        isOpen(item) &&
        ((item.rule === 'api-error-rate' && signal.rule.startsWith('api-error-rate:')) ||
          (item.rule === 'api-slo' && signal.rule.startsWith('api-slo:')) ||
          ((item.rule === 'non-ai-latency' || item.rule === 'ai-latency') &&
            signal.rule.startsWith('api-latency:')))
    );
    if (legacy) {
      legacy.rule = signal.rule;
      related.push(legacy);
    }
    const current = related.find(isOpen);
    if (
      signal.decision === 'bad' &&
      !current &&
      !related.some((item) => item.detectedAt >= signal.window)
    ) {
      const incident: Incident = {
        id: randomUUID(),
        rule: signal.rule,
        service: signal.service,
        severity: signal.severity,
        status: 'open',
        detectedAt: now,
        openedAt: now,
        issue: signal.issue,
        evidence: signal.evidence,
        errorGroup: signal.errorGroup,
        trace: signal.trace,
      };
      state.incidents.push(incident);
      queue(state, incident, 'opened', config, now);
    } else if (
      signal.decision === 'good' &&
      current &&
      signal.window > current.detectedAt - hourMs
    ) {
      current.status = 'recovered';
      current.recoveredAt = now;
      queue(state, current, 'recovered', config, now);
    }
  }
}

export async function evaluateIncidents(
  store: ObserveStore,
  config: ObserveConfig,
  now: number,
  receipt?: MonitorReceipt
) {
  const end = Math.floor(now / hourMs) * hourMs;
  const [buckets, checks] = await Promise.all([
    store.buckets(end - 2 * hourMs, end),
    store.checks(now - 3 * hourMs, now + 1),
  ]);
  const signals = evaluateSignals(buckets, checks, config, now);
  return store.edit(now, (state) => {
    const errors = errorGroups(flatten(buckets), state);
    for (const signal of signals) {
      const match = errors.find(
        (entry) => entry.service === signal.service || entry.endpoint === signal.service
      );
      if (match) {
        signal.errorGroup = match.id;
        signal.trace = match.trace;
      }
    }
    applySignals(state, signals, config, now);
    const monitor = state.monitor;
    const marker = receipt?.event === 'schedule' ? monitor?.scheduled : monitor?.manual;
    const duplicate = Boolean(
      receipt && marker && marker.slot >= receipt.slot && marker.provider === receipt.provider
    );
    if (
      receipt &&
      (!marker ||
        marker.slot < receipt.slot ||
        (marker.provider !== receipt.provider && marker.evaluatedAt < now))
    ) {
      state.monitor = {
        ...monitor,
        [receipt.event === 'schedule' ? 'scheduled' : 'manual']: receipt,
        ...(receipt.healthy
          ? {
              lastSuccess: Math.max(monitor?.lastSuccess ?? 0, receipt.observedAt),
              ...(receipt.event === 'manual' &&
              receipt.evaluatedAt >= (monitor?.lastManualSuccess?.evaluatedAt ?? 0)
                ? { lastManualSuccess: receipt }
                : {}),
            }
          : {}),
        evaluatedAt: Math.max(monitor?.evaluatedAt ?? 0, now),
      };
    }
    return {
      careerEnabled: state.careerEnabled ?? null,
      alertsDue: state.alerts.some(
        (item) => ['pending', 'sending'].includes(item.status) && item.nextAt <= now
      ),
      duplicate,
      revision: state.revision + 1,
    };
  });
}

export function incidentAction(
  state: State,
  id: string,
  action: 'acknowledge' | 'resolve',
  now: number,
  notes?: string
) {
  const entry = state.incidents.find((incident) => incident.id === id);
  if (!entry || entry.status === 'resolved') return false;
  if (action === 'acknowledge') {
    if (entry.status !== 'open') return false;
    entry.status = 'acknowledged';
    entry.acknowledgedAt = now;
  } else {
    entry.status = 'resolved';
    entry.resolvedAt = now;
    entry.notes = notes;
  }
  return true;
}

export function alertMessage(alert: Alert, incident?: Incident) {
  const footer =
    'Dashboard\nhttps://mazhar-portfolio-gamma.vercel.app/admin/analytics#system-health/incidents';
  if (!incident || alert.kind === 'test')
    return (
      'PORTFOLIO INTELLIGENCE\n\nTelegram delivery test\n' + formatIst(alert.at) + '\n\n' + footer
    );
  const code = 'INC-' + incident.id.slice(0, 8).toUpperCase();
  const service = serviceNames[incident.service];
  if (alert.kind === 'recovered') {
    const seconds = Math.max(
      0,
      Math.floor(((incident.recoveredAt ?? alert.at) - incident.openedAt) / 1000)
    );
    return [
      'PORTFOLIO INTELLIGENCE',
      '',
      'Service recovered',
      'Service · ' + service,
      'Incident · ' + code,
      'Duration · ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's',
      'Recovered · ' + formatIst(incident.recoveredAt ?? alert.at),
      '',
      footer,
    ].join('\n');
  }
  return [
    'PORTFOLIO INTELLIGENCE',
    '',
    'Incident opened',
    'Service · ' + service,
    'Severity · ' + incident.severity,
    'Issue · ' + incident.issue,
    'Evidence · ' + incident.evidence,
    'Detected · ' + formatIst(incident.detectedAt),
    'Incident · ' + code,
    '',
    footer,
  ].join('\n');
}

export function queueTest(state: State, now: number) {
  if (state.alerts.some((item) => item.kind === 'test' && now - item.at < 15 * 60_000))
    return false;
  state.alerts.push({
    id: randomUUID(),
    severity: 'warning',
    kind: 'test',
    at: now,
    status: 'pending',
    attempts: 0,
    nextAt: now,
  });
  return true;
}

export async function deliverAlerts(
  store: ObserveStore,
  config: ObserveConfig,
  now: number,
  send = fetch
) {
  if (!queueAvailable(config)) return;
  const credentials = config.telegram!;
  const lease = randomUUID();
  const claimed = await store.edit(now, (state) => {
    if (
      state.alerts.some(
        (item) =>
          (item.status === 'sending' && item.nextAt > now) ||
          (item.deliveredAt && now - item.deliveredAt < 45_000)
      )
    )
      return null;
    for (const item of state.alerts) {
      if (item.status === 'sending' && item.nextAt <= now && item.attempts >= 3) {
        item.status = 'failed';
        item.reason = 'timeout';
        delete item.lease;
      }
    }
    const alert = state.alerts
      .filter(
        (item) => (item.status === 'pending' || item.status === 'sending') && item.nextAt <= now
      )
      .sort((a, b) => a.nextAt - b.nextAt || a.at - b.at)[0];
    if (!alert) return null;
    alert.status = 'sending';
    alert.lease = lease;
    alert.nextAt = now + 60_000;
    alert.attempts++;
    return {
      alert: { ...alert },
      incident: state.incidents.find((item) => item.id === alert.incident),
    };
  });
  if (!claimed) return;
  const response = await sendTelegram(
    credentials,
    alertMessage(claimed.alert, claimed.incident),
    send
  );
  const delivered = response === 'accepted';
  const reason = response === 'configuration' || response === 'timeout' ? response : 'provider';
  await store.edit(now, (state) => {
    const current = state.alerts.find(
      (item) => item.id === claimed.alert.id && item.lease === lease
    );
    if (!current) return;
    delete current.lease;
    if (delivered) {
      current.status = 'delivered';
      current.deliveredAt = now;
      delete current.reason;
    } else {
      current.status = current.attempts >= 3 || reason === 'configuration' ? 'failed' : 'pending';
      current.reason = reason;
      current.nextAt = now + (current.attempts === 1 ? 120_000 : 600_000);
    }
  });
}
