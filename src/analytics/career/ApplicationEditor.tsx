import { useState } from 'react';
import type { FormEvent } from 'react';
import { employments, statuses, workModes } from '../../../shared/career';
import type { Application, Interview } from '../../../shared/career';
import { errorMessage } from '../client';
import { StateMessage } from '../ui';
import type { CareerContext } from './client';
import { careerWrite } from './client';
import { fromLocalInput, localInput, sourceOptions, milestoneFields } from './display';

const fields = [
  ['company', 'Company', 100],
  ['title', 'Job title', 140],
  ['category', 'Role category', 60],
  ['location', 'Location', 100],
  ['experience', 'Experience requirements', 160],
  ['posting', 'Job posting URL', 600],
  ['contactName', 'Recruiter or hiring contact', 100],
  ['contact', 'Contact information', 240],
] as const;
const inputValue = (form: FormData, key: string) => String(form.get(key) ?? '');

export default function ApplicationEditor({
  record,
  context,
  cancel,
  saved,
}: {
  record?: Application;
  context: CareerContext;
  cancel: () => void;
  saved: (record: Application) => void;
}) {
  const [key] = useState(() => record?.id ?? crypto.randomUUID());
  const [rounds, setRounds] = useState(() => record?.interviews.map((row) => row.id) ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const value = (key: string) => inputValue(form, key);
    const number = (key: string) => (value(key) ? Number(value(key)) : null);
    try {
      const interviews: Interview[] = rounds.map((id) => ({
        id,
        at: fromLocalInput(value('at-' + id), context.timezone),
        round: value('round-' + id),
        held: form.has('held-' + id),
      }));
      const savedRecord = await careerWrite<Application>({
        operation: 'application',
        id: key,
        revision: record?.revision ?? 0,
        fields: {
          ...Object.fromEntries(fields.map(([key]) => [key, value(key)])),
          source: value('source'),
          status: value('status'),
          workplace: value('workplace'),
          employment: value('employment'),
          minPay: number('minPay'),
          maxPay: number('maxPay'),
          currency: value('currency').toUpperCase(),
          notes: value('notes'),
          description: value('description'),
          milestones: Object.fromEntries(
            milestoneFields.flatMap(([key]) => (value(key) ? [[key, value(key)]] : []))
          ),
          interviews,
          campaignId: value('campaign') || null,
          assessmentId: value('assessment') || null,
        },
      });
      saved(savedRecord);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="career-form" onSubmit={(event) => void submit(event)}>
      <fieldset className="career-grid" disabled={busy}>
        <legend>Application details</legend>
        {fields.map(([key, label, maximum]) => (
          <label key={key}>
            {label}
            <input
              type={key === 'posting' ? 'url' : 'text'}
              name={key}
              maxLength={maximum}
              required={key === 'company' || key === 'title'}
              defaultValue={record?.[key]}
            />
          </label>
        ))}
        <label>
          Application source
          <select name="source" defaultValue={record?.source ?? context.source}>
            {sourceOptions.map(([value]) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Application status
          <select name="status" defaultValue={record?.status ?? 'Saved'}>
            {statuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          Work arrangement
          <select name="workplace" defaultValue={record?.workplace ?? ''}>
            <option value="">Unspecified</option>
            {workModes.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Employment type
          <select name="employment" defaultValue={record?.employment ?? ''}>
            <option value="">Unspecified</option>
            {employments.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Minimum compensation
          <input
            name="minPay"
            defaultValue={record?.minPay ?? ''}
            type="number"
            min="0"
            step="any"
          />
        </label>
        <label>
          Maximum compensation
          <input
            name="maxPay"
            defaultValue={record?.maxPay ?? ''}
            type="number"
            min="0"
            step="any"
          />
        </label>
        <label>
          Currency code
          <input name="currency" defaultValue={record?.currency} maxLength={3} placeholder="INR" />
        </label>
        <label>
          Associated campaign
          <select name="campaign" defaultValue={record?.campaignId ?? ''}>
            <option value="">No campaign</option>
            {record?.campaignId &&
              !context.campaigns.some((item) => item.id === record.campaignId) && (
                <option value={record.campaignId}>Removed campaign</option>
              )}
            {context.campaigns.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.archived ? ' (archived)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Saved AI assessment
          <select name="assessment" defaultValue={record?.assessmentId ?? ''}>
            <option value="">No assessment</option>
            {context.assessments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label className="career-full">
          Job description
          <textarea name="description" maxLength={6000} defaultValue={record?.description} />
        </label>
        <label className="career-full">
          Private notes
          <textarea name="notes" maxLength={2000} defaultValue={record?.notes} />
        </label>
      </fieldset>
      <fieldset className="career-grid" disabled={busy}>
        <legend>Recorded milestones</legend>
        <small className="career-full">
          Record dates as they actually occurred. Submission date counts this record as an
          application.
        </small>
        {milestoneFields.map(([key, label]) => (
          <label key={key}>
            {label}
            <input type="date" name={key} defaultValue={record?.milestones[key]} />
          </label>
        ))}
      </fieldset>
      <fieldset className="career-form" disabled={busy}>
        <legend>Interview rounds</legend>
        <small>Times use {context.timezone}. Mark an interview held after it takes place.</small>
        {rounds.map((id, index) => {
          const row = record?.interviews.find((entry) => entry.id === id);
          return (
            <div className="career-grid career-round" key={id}>
              <label>
                Round {index + 1}
                <input name={'round-' + id} required maxLength={60} defaultValue={row?.round} />
              </label>
              <label>
                Interview date and time
                <input
                  name={'at-' + id}
                  required
                  type="datetime-local"
                  defaultValue={row && localInput(row.at, context.timezone)}
                />
              </label>
              <label>
                <input name={'held-' + id} type="checkbox" defaultChecked={row?.held} /> Held
              </label>
              <button
                type="button"
                onClick={() => setRounds((current) => current.filter((entry) => entry !== id))}
              >
                Remove round {index + 1}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          disabled={rounds.length >= 12}
          onClick={() => setRounds((current) => [...current, crypto.randomUUID()])}
        >
          Add interview round
        </button>
      </fieldset>
      <StateMessage error={error} />
      <div className="career-actions career-submit">
        <button type="button" onClick={cancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save application'}
        </button>
      </div>
    </form>
  );
}
