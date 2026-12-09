import { formatIst } from '../../../shared/analytics';
import { num } from '../client';

export const stamp = (value?: number | null) =>
  value === null || value === undefined ? 'Unknown' : formatIst(value);
export const millis = (value: number | null) =>
  value === null ? 'Insufficient data' : num.format(Math.round(value)) + ' ms';
