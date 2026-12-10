import type { ReactNode } from 'react';
import type { ApplicationSummary } from '../../../shared/career';
import PortfolioDialog, { DialogCloseButton } from '../../components/modals/PortfolioDialog';
import { applicationLink, rate, sourceOptions } from './display';
import type { Cohort, CampaignMetrics } from './display';
import { Panel, SelectField, StateMessage } from '../ui';
import './career.css';

export function CareerDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  return (
    <PortfolioDialog
      titleId="career-dialog-title"
      className="intelligence-modal career-modal"
      onClose={close}
    >
      <header className="case-study-header intelligence-modal-header">
        <h2 id="career-dialog-title">{title}</h2>
        <DialogCloseButton label="Close dialog" onClose={close} />
      </header>
      <div className="intelligence-modal-body career-stack">{children}</div>
    </PortfolioDialog>
  );
}

export function SourceFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <SelectField
      label="Application source"
      value={value}
      options={[['', 'All application sources'], ...sourceOptions]}
      onChange={onChange}
    />
  );
}

export function Kpis({ rows }: { rows: [string, number | string, string?][] }) {
  return (
    <div className="intelligence-kpis">
      {rows.map(([label, value, detail]) => (
        <article className="analytics-panel intelligence-kpi career-kpi" key={label}>
          <h2>{label}</h2>
          <strong>{value}</strong>
          {detail && <small>{detail}</small>}
        </article>
      ))}
    </div>
  );
}

export function Bars({
  values,
  empty = 'No records in this range.',
}: {
  values: [string, number][];
  empty?: string;
}) {
  const max = Math.max(1, ...values.map(([, count]) => count));
  return values.length ? (
    <ul className="career-bars">
      {values.map(([label, count]) => (
        <li key={label}>
          <span>{label}</span>
          <meter min={0} max={max} value={count} aria-label={label} />
          <strong>{count}</strong>
        </li>
      ))}
    </ul>
  ) : (
    <StateMessage empty={empty} />
  );
}

export function CohortTable({ title, rows }: { title: string; rows: Cohort }) {
  return (
    <Panel title={title}>
      {rows.length ? (
        <div className="career-table-wrap" tabIndex={0} role="region" aria-label={title}>
          <table className="intelligence-table">
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">Submitted</th>
                <th scope="col">Responses</th>
                <th scope="col">Interviews</th>
                <th scope="col">Offers</th>
                <th scope="col">Response rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.submitted}</td>
                  <td>{row.responses}</td>
                  <td>{row.interviewed}</td>
                  <td>{row.offers}</td>
                  <td>{rate(row.responseRate, row.submitted, 5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <StateMessage empty="No applications in this group." />
      )}
    </Panel>
  );
}

export function CampaignRates({
  rows,
  caption,
}: {
  rows: (CampaignMetrics & { label: string; name?: string })[];
  caption: string;
}) {
  return rows.length ? (
    <div className="career-table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="intelligence-table">
        <thead>
          <tr>
            <th scope="col">Group</th>
            <th scope="col">Sessions</th>
            <th scope="col">Resume rate</th>
            <th scope="col">Contact rate</th>
            <th scope="col">Project rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 25).map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.name ?? row.label}</th>
              <td>{row.sessions}</td>
              <td>{rate(row.resumeSessions / row.sessions, row.sessions, 5)}</td>
              <td>{rate(row.contactSessions / row.sessions, row.sessions, 5)}</td>
              <td>{rate(row.projectSessions / row.sessions, row.sessions, 5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <StateMessage empty="No anonymous activity in this range." />
  );
}

export function ApplicationLink({
  row,
}: {
  row: Pick<ApplicationSummary, 'id' | 'title' | 'company'>;
}) {
  return (
    <a className="intelligence-link" href={applicationLink(row.id)}>
      {row.title} · {row.company}
    </a>
  );
}
