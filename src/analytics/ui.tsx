import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Download } from 'lucide-react';
import { activityPageSizes } from '../../shared/analytics';
import type { PageOf } from '../../shared/intelligence';
import { downloadCsv, errorMessage, num } from './client';

export function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="intelligence-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'analytics-panel intelligence-panel ' + className} aria-label={title}>
      <div className="intelligence-panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ViewAll({ href, name }: { href: string; name: string }) {
  return (
    <a className="intelligence-link" href={href}>
      View {name} <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}

export function StateMessage({
  loading,
  error,
  empty,
}: {
  loading?: boolean;
  error?: string;
  empty?: string;
}) {
  if (error)
    return (
      <p className="analytics-state" role="alert">
        {error}
      </p>
    );
  if (loading)
    return (
      <p className="analytics-state" role="status">
        Loading data…
      </p>
    );
  return empty ? <p className="analytics-state">{empty}</p> : null;
}

export function Pager<T>({
  data,
  size,
  loading,
  onPage,
  onSize,
  name = 'Activity pages',
}: {
  data?: PageOf<T>;
  size: number;
  loading: boolean;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  name?: string;
}) {
  const page = data?.page ?? 1;
  const pages = data?.totalPages ?? 0;
  return (
    <nav className="analytics-pagination" aria-label={name}>
      <span aria-live="polite">
        {data && data.totalRecords > 0
          ? 'Showing ' +
            num.format((page - 1) * data.pageSize + 1) +
            '–' +
            num.format((page - 1) * data.pageSize + data.records.length) +
            ' of ' +
            num.format(data.totalRecords) +
            ' records'
          : loading
            ? 'Loading records…'
            : 'Showing 0 of 0 records'}
      </span>
      <SelectField
        label="Rows per page"
        value={String(size)}
        options={activityPageSizes.map((value) => [String(value), String(value)])}
        onChange={(value) => onSize(Number(value))}
      />
      <div className="analytics-page-buttons">
        <button type="button" disabled={loading || page <= 1} onClick={() => onPage(1)}>
          First
        </button>
        <button type="button" disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <span>
          Page {pages ? page : 0} of {pages}
        </span>
        <button type="button" disabled={loading || page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </button>
        <button type="button" disabled={loading || page >= pages} onClick={() => onPage(pages)}>
          Last
        </button>
      </div>
    </nav>
  );
}

export function ExportButton({
  action,
  query,
}: {
  action: 'export' | 'campaign-export' | 'health';
  query: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const target = document.getElementById('intelligence-export');
  async function exportData() {
    setBusy(true);
    setMessage('');
    try {
      await downloadCsv(action, query);
      setMessage('CSV export is ready.');
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const button = (
    <div>
      <button
        className="intelligence-header-action"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void exportData()}
      >
        <Download size={16} aria-hidden="true" /> Export CSV
      </button>
      {message && (
        <p className="analytics-sr" role="status">
          {message}
        </p>
      )}
    </div>
  );
  return target ? createPortal(button, target) : button;
}
