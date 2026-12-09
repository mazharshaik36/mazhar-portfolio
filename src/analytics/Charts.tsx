import { useId, useRef, useState } from 'react';
import type { Point } from '../../shared/analytics';
import type { IntelligenceReport, Metrics } from '../../shared/intelligence';
import { countryLabel, duration, num, percent, readable } from './client';
import { Panel, StateMessage } from './ui';
import type { ReactNode } from 'react';

export function RankChart({
  title,
  data,
  caption,
  action,
  countries = false,
  sessions = false,
  showPercent = false,
  denominator,
}: {
  title: string;
  data: Point[];
  caption?: string;
  action?: ReactNode;
  countries?: boolean;
  sessions?: boolean;
  showPercent?: boolean;
  denominator?: number;
}) {
  const max = Math.max(0, ...data.map(([, value]) => value));
  const total = denominator ?? data.reduce((sum, [, value]) => sum + value, 0);
  return (
    <Panel title={title} subtitle={caption} action={action} className="intelligence-chart">
      {max > 0 ? (
        <ol className="intelligence-ranked">
          {data.map(([label, value]) => {
            const name =
              countries && label !== 'Other countries' ? countryLabel(label) : readable(label);
            return (
              <li
                key={label}
                title={name + ': ' + num.format(value) + (sessions ? ' sessions' : '')}
                tabIndex={0}
              >
                <div>
                  <span>{name}</span>
                  <strong>
                    {num.format(value)}
                    {showPercent && total > 0 && <small> · {percent(value / total)}</small>}
                  </strong>
                </div>
                <span className="intelligence-meter" aria-hidden="true">
                  <i style={{ width: percent(value / max) }} />
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <StateMessage empty="No activity in this range." />
      )}
    </Panel>
  );
}

export function Trend({ trend }: { trend: IntelligenceReport['trend'] }) {
  const [selected, setSelected] = useState<number>();
  const columns = useRef<Array<HTMLButtonElement | null>>([]);
  const description = useId();
  const { points, granularity } = trend;
  const max = Math.max(0, ...points.flatMap(([, visitors, views]) => [visitors, views]));
  const step = Math.max(1, Math.ceil(max / 4));
  const ceiling = step * 4;
  const x = (index: number) => ((index + 0.5) / Math.max(points.length, 1)) * 100;
  const y = (value: number) => 100 - (value / ceiling) * 100;
  const latestActivity = points.findLastIndex(([, visitors, views]) => visitors > 0 || views > 0);
  const index = Math.min(selected ?? latestActivity, points.length - 1);
  const active = points[index];
  const label = (value: string) => (granularity === 'hourly' ? value.slice(11) : value.slice(5));
  const coordinates = (series: 1 | 2) =>
    points.map((point, index) => x(index) + ',' + y(point[series])).join(' ');
  return (
    <Panel
      title="Traffic overview"
      subtitle={readable(granularity) + ' totals in IST'}
      className="intelligence-trend"
      action={
        <ul className="intelligence-legend">
          <li>
            <i /> Unique visitors
          </li>
          <li>
            <i /> Page views
          </li>
        </ul>
      }
    >
      {max === 0 ? (
        <StateMessage empty="No traffic recorded in this range." />
      ) : (
        <>
          <p id={description} className="analytics-sr">
            Use the arrow keys to explore dates, or open the accessible data table.
          </p>
          <div className="intelligence-trend-frame">
            <div className="intelligence-axis" aria-hidden="true">
              {[4, 3, 2, 1, 0].map((tick) => (
                <span key={tick}>{num.format(tick * step)}</span>
              ))}
            </div>
            <div className="intelligence-trend-plot" aria-describedby={description}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polygon
                  className="intelligence-trend-fill"
                  points={x(0) + ',100 ' + coordinates(1) + ' ' + x(points.length - 1) + ',100'}
                />
                <polyline
                  className="intelligence-trend-visitors"
                  points={coordinates(1)}
                  vectorEffect="non-scaling-stroke"
                />
                <polyline
                  className="intelligence-trend-views"
                  points={coordinates(2)}
                  vectorEffect="non-scaling-stroke"
                />
                {points.length === 1 && (
                  <>
                    <circle cx="50" cy={y(points[0][1])} r="1" />
                    <circle cx="50" cy={y(points[0][2])} r="1" />
                  </>
                )}
              </svg>
              <div className="intelligence-trend-points">
                {points.map(([time, visitors, views], position) => (
                  <button
                    key={time}
                    type="button"
                    ref={(element) => {
                      columns.current[position] = element;
                    }}
                    tabIndex={position === index ? 0 : -1}
                    aria-label={
                      time + ' IST, ' + visitors + ' unique visitors, ' + views + ' page views'
                    }
                    aria-pressed={position === index}
                    onMouseEnter={() => setSelected(position)}
                    onFocus={() => setSelected(position)}
                    onClick={() => setSelected(position)}
                    onKeyDown={(event) => {
                      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const next =
                        event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? points.length - 1
                            : Math.max(
                                0,
                                Math.min(
                                  points.length - 1,
                                  position + (event.key === 'ArrowLeft' ? -1 : 1)
                                )
                              );
                      columns.current[next]?.focus();
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="intelligence-trend-labels" aria-hidden="true">
              {[...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].map(
                (index) => (
                  <span key={index}>{label(points[index][0])}</span>
                )
              )}
            </div>
          </div>
          {active && (
            <p className="intelligence-trend-reading">
              <strong>{active[0]} IST</strong>
              <span>{num.format(active[1])} visitors</span>
              <span>{num.format(active[2])} page views</span>
            </p>
          )}
          <details className="intelligence-data-details">
            <summary>View chart data</summary>
            <table className="intelligence-table">
              <caption>
                Traffic trend by{' '}
                {granularity === 'hourly' ? 'hour' : granularity === 'weekly' ? 'week' : 'day'} in
                IST
              </caption>
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Visitors</th>
                  <th scope="col">Page views</th>
                </tr>
              </thead>
              <tbody>
                {points.map(([time, visitors, views]) => (
                  <tr key={time}>
                    <th scope="row">{time}</th>
                    <td>{num.format(visitors)}</td>
                    <td>{num.format(views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </Panel>
  );
}

export function SourceComparison({ rows }: { rows: [string, Metrics][] }) {
  return (
    <Panel title="Source comparison" subtitle="Engagement and interactions by session attribution.">
      {rows.length ? (
        <table className="intelligence-table intelligence-responsive-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Sessions</th>
              <th scope="col">Engagement</th>
              <th scope="col">Avg. active time</th>
              <th scope="col">Resume</th>
              <th scope="col">Contact</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([source, data]) => (
              <tr key={source}>
                <th scope="row">{source}</th>
                <td data-label="Sessions">{num.format(data.sessions)}</td>
                <td data-label="Engagement">{percent(data.engagementRate)}</td>
                <td data-label="Avg. active time">{duration(data.averageEngagementSeconds)}</td>
                <td data-label="Resume">{num.format(data.resumeInteractions)}</td>
                <td data-label="Contact">{num.format(data.contactInteractions)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <StateMessage empty="No attributed sessions in this range." />
      )}
    </Panel>
  );
}
