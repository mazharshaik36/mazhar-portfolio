export const monitorInterval = 5 * 60_000;
export const careerRedisPrefix = '{pi:career:v1}:';
export const careerEligibilitySuffix = 'notification-enabled';
export const careerAiDailyLimit = 3;
export const careerTelegramDailyLimit = 5;

export type SchedulerProvider = 'github' | 'cloudflare';
export type MonitorExecution = {
  provider: SchedulerProvider | 'local';
  event: 'schedule' | 'manual';
  id: string | null;
};
export type MonitorReceipt = MonitorExecution & {
  slot: number;
  observedAt: number;
  evaluatedAt: number;
  checks: number;
  healthy: boolean;
};
export type MonitorHistory = {
  scheduled?: MonitorReceipt;
  manual?: MonitorReceipt;
  lastManualSuccess?: MonitorReceipt;
  lastSuccess?: number;
  evaluatedAt: number;
};
export type SchedulerStatus = {
  provider: SchedulerProvider;
  configuration: 'Configured' | 'Unavailable';
  freshness: 'Recent observations' | 'Unknown';
  cadenceMinutes: number;
  scheduled: MonitorReceipt | null;
  manual: MonitorReceipt | null;
  lastSuccess: number | null;
  evaluatedAt: number | null;
  missingSlots: number;
  expectedSlots: number;
  career: 'Disabled' | 'Configured' | 'Unknown' | 'Unavailable';
};

export type BudgetRow = {
  resource: string;
  type: 'Measured' | 'Estimated' | 'Unknown';
  usage: string;
  allowance: string;
  remaining?: number;
  status?: 'Within limit' | 'Warning' | 'High usage' | 'Critical';
  note: string;
};
