import type { BudgetRow, SchedulerStatus } from './operations.ts';
export const healthTabs = [
  ['overview', 'Health Overview'],
  ['performance', 'API Performance'],
  ['dependencies', 'Dependencies'],
  ['errors', 'Errors'],
  ['traces', 'Request Traces'],
  ['incidents', 'Incidents'],
  ['deployments', 'Deployments'],
  ['resources', 'Resource Usage'],
  ['alerting', 'Alerting'],
] as const;
export type HealthTab = (typeof healthTabs)[number][0];

export const endpoints = [
  'analytics-ingestion',
  'analytics-admin',
  'campaigns',
  'ai-insights',
  'portfolio-ai',
  'admin-auth',
] as const;
export type Endpoint = (typeof endpoints)[number];
export const services = ['frontend', 'public-health', ...endpoints, 'redis', 'gemini'] as const;
export type Service = (typeof services)[number];
export const serviceNames: Record<Service, string> = {
  frontend: 'Public portfolio frontend',
  'public-health': 'Public health endpoint',
  'analytics-ingestion': 'Analytics ingestion API',
  'analytics-admin': 'Administrative analytics API',
  campaigns: 'Campaign management API',
  'ai-insights': 'AI Insights API',
  'portfolio-ai': 'Portfolio AI assistant API',
  'admin-auth': 'Administrative authentication',
  redis: 'Upstash Redis',
  gemini: 'Google Gemini',
};
export const methods = ['GET', 'POST', 'HEAD', 'OTHER'] as const;
export type Method = (typeof methods)[number];
export const errorNames = {
  none: 'No error',
  invalid: 'Request rejected',
  unauthorized: 'Authentication or origin denied',
  limited: 'Application rate limit',
  quota: 'Provider quota or rate limit',
  timeout: 'Operation timed out',
  network: 'Network connection failed',
  upstream: 'Provider service error',
  configuration: 'Service is not configured',
  invalid_response: 'Response validation failed',
  internal: 'Application operation failed',
  cancelled: 'Request cancelled',
} as const;
export type ErrorCategory = keyof typeof errorNames;
export type Outcome = 'success' | 'expected' | 'degraded' | 'failure' | 'cancelled';
export type Status = 'Operational' | 'Degraded' | 'Unavailable' | 'Unknown' | 'Not configured';
export type Operation =
  | 'request-validation'
  | 'authentication'
  | 'analytics-aggregation'
  | 'response-serialization'
  | 'request-handling'
  | 'redis-command'
  | 'redis-batch'
  | 'gemini-stream'
  | 'gemini-generate'
  | 'gemini-embed'
  | 'cache-lookup'
  | 'career-cache-lookup';
export type Span = {
  id: string;
  parent: string;
  operation: Operation;
  service?: 'redis' | 'gemini';
  offset: number;
  duration: number;
  outcome: Outcome;
  error: ErrorCategory;
  model?: string;
  cache?: 'hit' | 'miss';
  tokens?: { input?: number; output?: number };
};
export type Deployment = {
  id: string;
  commit: string | null;
  branch: string | null;
  environment: string | null;
  firstObservedAt: number;
  lastObservedAt: number;
};
export type Trace = {
  id: string;
  at: number;
  endpoint: Endpoint;
  method: Method;
  status: number;
  duration: number;
  outcome: Outcome;
  error: ErrorCategory;
  fallback: boolean;
  deployment: string | null;
  dependencies: number;
  spans: Span[];
};
export type TraceSummary = Omit<Trace, 'spans'>;
export type ExternalCheck = {
  target: 'frontend' | 'public-health';
  at: number;
  ok: boolean;
  duration: number;
};
export type ServiceObservation = {
  at: number;
  latency: number;
  successAt: number | null;
  failureAt: number | null;
  fails: number;
  outcome: Outcome;
  error: ErrorCategory;
};
export type ServiceHealth = {
  service: Service;
  status: Status;
  observation: ServiceObservation | null;
  incidentId?: string;
};

export type Stat = {
  count: number;
  average: number | null;
  min: number | null;
  max: number | null;
  p50: number | null;
  p95: number | null;
  p99: number | null;
};
export type PeriodStats = {
  duration: Stat;
  success: number;
  expected: number;
  degraded: number;
  failures: number;
  cancelled: number;
  client: number;
  server: number;
  fallback: number;
  availability: number | null;
  rpm: number;
  rps: number;
};
export type DependencyStats = {
  service: 'redis' | 'gemini';
  endpoint: Endpoint;
  operation: Operation;
  model: string | null;
  duration: Stat;
  success: number;
  failures: number;
  quota: number;
  timeout: number;
  network: number;
  hits: number;
  misses: number;
  inputTokens: number | null;
  outputTokens: number | null;
};
export type ErrorGroup = {
  id: string;
  service: Service;
  endpoint: Endpoint;
  operation: Operation;
  category: ErrorCategory;
  first: number;
  last: number;
  count: number;
  severity: Severity;
  state: 'open' | 'acknowledged' | 'resolved';
  trace?: { id: string; at: number };
  deployment: string | null;
  incident?: string;
};
export type Severity = 'warning' | 'critical';
export const resolutionNotes = [
  'Verified recovery',
  'Resolved after configuration change',
  'Resolved after rollout',
  'Resolved by provider',
  'Duplicate or superseded',
] as const;
export type Incident = {
  id: string;
  rule: string;
  service: Service;
  severity: Severity;
  status: 'open' | 'acknowledged' | 'recovered' | 'resolved';
  detectedAt: number;
  openedAt: number;
  acknowledgedAt?: number;
  recoveredAt?: number;
  resolvedAt?: number;
  issue: string;
  evidence: string;
  notes?: string;
  errorGroup?: string;
  trace?: { id: string; at: number };
};
export type Alert = {
  id: string;
  incident?: string;
  service?: Service;
  severity: Severity;
  kind: 'opened' | 'recovered' | 'test';
  at: number;
  status: 'pending' | 'sending' | 'delivered' | 'failed';
  attempts: number;
  nextAt: number;
  deliveredAt?: number;
  reason?: 'timeout' | 'provider' | 'configuration';
};
export type AlertSettings = { minimumSeverity: Severity; cooldownMinutes: number };
export type HealthPage<T> = {
  records: T[];
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  asOf: number;
};
export type Coverage = {
  expected: number;
  success: number;
  failed: number;
  missing: number;
  availability: number | null;
};
export type Timeline = {
  at: number;
  expected: number;
  success: number;
  failed: number;
  missing: number;
};
export type HealthTarget = 'checkedAvailability' | 'apiSuccess' | 'nonAiP95' | 'aiP95';
export type Objective = {
  target: number;
  observed: number | null;
  sample: number;
  budget: number | null;
  used: number | null;
  unit: 'checks' | 'requests' | 'ms';
};
export type HealthReport = {
  updatedAt: number;
  start: number;
  end: number;
  metrics: PeriodStats;
  previous: PeriodStats | null;
  trend: { at: number; value: PeriodStats }[];
  endpoints: { endpoint: Endpoint; metrics: PeriodStats }[];
  statuses: [number, number][];
  dependencies: DependencyStats[];
  services: ServiceHealth[];
  checks: {
    service: ExternalCheck['target'];
    totals: Coverage;
    timeline: Timeline[];
    lastSuccess: number | null;
  }[];
  incidents: number;
  status: Status;
  objectives: Record<HealthTarget, Objective>;
  monitoring: boolean;
};
export type DeploymentReport = {
  updatedAt: number;
  current: Deployment | null;
  records: Deployment[];
  impact: {
    before: PeriodStats;
    after: PeriodStats;
    windowHours: number;
    dependencyFailures: [number, number];
    aiFailures: [number, number];
  } | null;
};
export type UsageReport = {
  updatedAt: number;
  requests: number;
  redis: number;
  gemini: number;
  tokensIn: number | null;
  tokensOut: number | null;
  metricsBuckets: number;
  traceRecords: number;
  checks: number;
  traceDays: number;
  metricDays: number;
  budget?: BudgetRow[];
  careerProcessingAt?: number | null;
  scheduler?: SchedulerStatus;
};
export type AlertReport = HealthPage<Alert> & {
  updatedAt: number;
  configured: boolean;
  enabled: boolean;
  schedulerConfigured: boolean;
  scheduler?: Pick<SchedulerStatus, 'provider' | 'scheduled' | 'career'>;
  settings: AlertSettings;
  lastDelivered: number | null;
};
