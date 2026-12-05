import { experience } from '../../src/data/portfolio.ts';
import type { Duration } from '../../shared/ai.ts';

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

export function countCalendarMonths(periods: string[]): number | null {
  if (!periods.length) return null;
  const covered = new Set<number>();
  for (const period of periods) {
    const dates = /^(\w{3}) (\d{4}) — (\w{3}) (\d{4})$/.exec(period);
    if (!dates) return null;
    const [, startMonth, startYear, endMonth, endYear] = dates;
    const startIndex = months.indexOf(startMonth);
    const endIndex = months.indexOf(endMonth);
    const start = Number(startYear) * 12 + startIndex;
    const end = Number(endYear) * 12 + endIndex;
    if (startIndex < 0 || endIndex < 0 || start > end) return null;
    for (let month = start; month <= end; month++) covered.add(month);
  }
  return covered.size;
}

// These roles explicitly document backend work as part of the role description.
const backendCompanies = new Set([
  'Synechron Technologies',
  'Allen Digital',
  'R STAR Technologies',
]);
const softwareRoles = experience.filter((job) => /\bSoftware Engineer\b/.test(job.role));

export const engineeringRoles = softwareRoles.map(
  ({ company, role, project, period, description }) => ({
    company,
    role,
    project,
    period,
    description,
  })
);

export const durations: Duration[] = [
  { label: 'Total professional', months: countCalendarMonths(experience.map((job) => job.period)) },
  {
    label: 'Software engineering',
    months: countCalendarMonths(softwareRoles.map((job) => job.period)),
  },
  {
    label: 'Backend engineering',
    months: countCalendarMonths(
      experience
        .filter((job) => backendCompanies.has(job.company) && /backend/i.test(job.description))
        .map((job) => job.period)
    ),
  },
  { label: 'Leadership', months: null },
];
