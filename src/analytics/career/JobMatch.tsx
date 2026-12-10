import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Assessment, AssessmentSummary, MatchItem } from '../../../shared/career';
import { errorMessage } from '../client';
import type { SectionProps } from '../client';
import { Panel, SelectField, StateMessage } from '../ui';
import type { CareerContext } from './client';
import { careerWrite, useCareer } from './client';
import { CareerDialog } from './presentation';
import { timestamp } from './display';

type Evidence = { id: string; title: string; href: string };
type AssessmentData = { assessment: Assessment; evidence: Evidence[]; cached?: boolean };
type SavedData = AssessmentData & { updatedAt: number };

function Requirements({
  rows,
  references,
}: {
  rows: MatchItem[];
  references: Map<string, Evidence>;
}) {
  return rows.length ? (
    <ul className="career-list">
      {rows.map((item) => (
        <li key={item.requirement}>
          <strong>{item.requirement}</strong> · {item.alignment}
          {item.evidence.length > 0 && (
            <ul>
              {item.evidence.map((id) => {
                const source = references.get(id);
                return (
                  source && (
                    <li key={id}>
                      <a
                        className="intelligence-link"
                        href={'/' + source.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {source.title}
                      </a>
                    </li>
                  )
                );
              })}
            </ul>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <StateMessage empty="No recognized requirements in this group." />
  );
}

function AssessmentView({ assessment, evidence, cached }: AssessmentData) {
  const [message, setMessage] = useState('');
  const result = assessment.result;
  const references = new Map(evidence.map((item) => [item.id, item]));
  const sections = [
    ['Interview questions', result.questions],
    ['Interview preparation', result.priorities],
    ['Resume emphasis', result.resume],
    ['Application strategy', result.strategy],
    ['Uncertainties', result.uncertainties],
  ] as const;
  return (
    <Panel
      title={assessment.title || 'Job match assessment'}
      subtitle={result.method + (cached ? ' · Cached result' : '')}
    >
      <div className="career-stack">
        <div>
          <p>
            <strong>Heuristic match {result.score === null ? 'N/A' : result.score + '/100'}</strong>
          </p>
          <p>
            Required recognized skills count twice as much as preferred skills. The score is the
            share of that weight with documented evidence, rounded to the nearest 10 points. It
            provides no ATS score or prediction of selection.
          </p>
          <p>
            Demonstrated means the skill appears in the evidence. Transferable indicates related
            evidence that needs context. Missing evidence indicates an unverified requirement. An
            explicit gap is recorded only when verified dates fall below the stated requirement.
          </p>
        </div>
        <details open>
          <summary>Required skills</summary>
          <Requirements rows={result.required} references={references} />
        </details>
        <details>
          <summary>Preferred skills</summary>
          <Requirements rows={result.preferred} references={references} />
        </details>
        <details>
          <summary>Engineering and experience alignment</summary>
          <Requirements rows={result.axes} references={references} />
        </details>
        {sections.map(([label, rows]) => (
          <details key={label}>
            <summary>{label}</summary>
            {rows.length ? (
              <ul>
                {rows.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            ) : (
              <StateMessage empty="No recommendations supported by the available evidence." />
            )}
          </details>
        ))}
        <div className="career-actions">
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard
                .writeText(
                  [...result.questions, ...result.priorities]
                    .map((value) => '- ' + value)
                    .join('\n')
                )
                .then(
                  () => setMessage('Interview preparation copied.'),
                  () => setMessage('Clipboard unavailable. Select and copy the recommendations.')
                )
            }
          >
            Copy interview preparation
          </button>
          {message && <span role="status">{message}</span>}
        </div>
        <small>
          Evidence version {assessment.evidenceVersion} · Model {assessment.model}
        </small>
      </div>
    </Panel>
  );
}

function MatchComparison({
  first,
  second,
  revision,
}: {
  first: string;
  second: string;
  revision: number;
}) {
  const a = useCareer<SavedData>('career-assessment', new URLSearchParams({ id: first }), revision);
  const b = useCareer<SavedData>(
    'career-assessment',
    new URLSearchParams({ id: second }),
    revision
  );
  return (
    <div className="career-columns">
      {[a, b].map((resource, index) => (
        <div key={index}>
          <StateMessage loading={resource.loading} error={resource.error} />
          {resource.data && <AssessmentView {...resource.data} />}
        </div>
      ))}
    </div>
  );
}

export default function JobMatch({ revision, onUpdated }: SectionProps) {
  const [, selected = '', applicationId = ''] = location.hash.split('/');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<AssessmentData>();
  const [savedId, setSavedId] = useState('');
  const [version, setVersion] = useState(0);
  const [compare, setCompare] = useState('');
  const [linking, setLinking] = useState(false);
  const [target, setTarget] = useState(applicationId);
  const [deleting, setDeleting] = useState(false);
  const active = selected !== 'application' ? selected : '';
  const history = useCareer<{ records: AssessmentSummary[]; updatedAt: number }>(
    'career-assessments',
    undefined,
    revision + version,
    onUpdated
  );
  const application = useCareer<{
    record: { title: string; description: string };
    updatedAt: number;
  }>(
    selected === 'application' && applicationId ? 'career-application' : null,
    new URLSearchParams({ id: applicationId }),
    revision + version
  );
  const open = useCareer<SavedData>(
    active ? 'career-assessment' : null,
    new URLSearchParams({ id: active }),
    revision + version
  );
  const links = useCareer<CareerContext>(
    linking ? 'career-context' : null,
    new URLSearchParams({ applications: '1' }),
    revision + version
  );
  const entries = history.data?.records ?? [];
  const saved = open.data?.assessment;
  const selectedApplication = links.data?.applications.find((row) => row.id === target);

  async function run(step: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await step();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  function generate(regenerate: boolean) {
    return run(async () => {
      const result = await careerWrite<AssessmentData>({
        operation: 'generate',
        title,
        description,
        applicationId: applicationId || null,
        regenerate,
      });
      setDraft(result);
      setSavedId('');
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void generate(false);
  }

  return (
    <div className="career-stack">
      <Panel
        title="Generate an assessment"
        subtitle="Paste job requirements manually. Leave out personal contact information and private notes. Assessment generation runs on request."
      >
        <StateMessage loading={application.loading} error={application.error} />
        <form className="career-form" onSubmit={submit}>
          <label>
            Assessment title
            <input
              maxLength={140}
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
          </label>
          <label>
            Job description
            <textarea
              required
              minLength={40}
              maxLength={6000}
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
            />
          </label>
          <div className="career-actions">
            {application.data && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDescription(application.data!.record.description);
                  setTitle(application.data!.record.title);
                }}
              >
                Use application description
              </button>
            )}
            <button type="submit" disabled={busy}>
              {busy ? 'Working…' : 'Generate assessment'}
            </button>
            {draft && (
              <button
                type="button"
                disabled={busy || description.trim().length < 40}
                onClick={() => void generate(true)}
              >
                Regenerate assessment
              </button>
            )}
          </div>
        </form>
      </Panel>
      <StateMessage error={error} />
      {notice && <p role="status">{notice}</p>}
      {draft && (
        <>
          <AssessmentView {...draft} />
          <div className="career-actions">
            <button
              type="button"
              disabled={busy || Boolean(savedId)}
              onClick={() =>
                void run(async () => {
                  const id = crypto.randomUUID();
                  await careerWrite({
                    operation: 'save-assessment',
                    id,
                    draftId: draft.assessment.id,
                    hash: draft.assessment.hash,
                    title: draft.assessment.title,
                  });
                  setSavedId(id);
                  setVersion((value) => value + 1);
                  setNotice('Assessment saved.');
                })
              }
            >
              Save assessment
            </button>
            {savedId && (
              <a className="intelligence-link" href={'#job-match/' + savedId}>
                View saved assessment
              </a>
            )}
          </div>
        </>
      )}
      <Panel title="Assessment history">
        <StateMessage
          loading={history.loading}
          error={history.error}
          empty={
            history.data && !entries.length
              ? 'No saved assessments. Generate a match and save it to start a history.'
              : undefined
          }
        />
        {entries.length > 0 && (
          <>
            <SelectField
              label="Saved assessment"
              value={active}
              options={[
                ['', 'Choose an assessment'],
                ...entries.map((row): [string, string] => [
                  row.id,
                  row.title + ' · ' + timestamp(row.createdAt, 'Asia/Kolkata'),
                ]),
              ]}
              onChange={(id) => {
                setCompare('');
                setLinking(false);
                location.hash = 'job-match' + (id ? '/' + id : '');
              }}
            />
            {saved && (
              <SelectField
                label="Compare with"
                value={compare}
                options={[
                  ['', 'Choose a second assessment'],
                  ...entries
                    .filter((row) => row.id !== active)
                    .map((row): [string, string] => [row.id, row.title]),
                ]}
                onChange={setCompare}
              />
            )}
          </>
        )}
        <StateMessage loading={open.loading} error={open.error} />
        {saved && (
          <div className="career-actions">
            <button type="button" onClick={() => setLinking(true)}>
              Associate with application
            </button>
            <button type="button" onClick={() => setDeleting(true)}>
              Delete assessment
            </button>
          </div>
        )}
      </Panel>
      {open.data &&
        (compare ? (
          <MatchComparison first={active} second={compare} revision={revision + version} />
        ) : (
          <AssessmentView {...open.data} />
        ))}
      {linking && saved && (
        <CareerDialog title="Associate assessment" close={() => setLinking(false)}>
          <StateMessage loading={links.loading} error={links.error || error} />
          {links.data && (
            <SelectField
              label="Related application"
              value={target}
              options={[
                ['', 'Choose an application'],
                ...links.data.applications.map((row): [string, string] => [
                  row.id,
                  row.title + ' · ' + row.company,
                ]),
              ]}
              onChange={setTarget}
            />
          )}
          <div className="career-actions career-submit">
            <button type="button" disabled={busy} onClick={() => setLinking(false)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !selectedApplication}
              onClick={() => {
                if (selectedApplication)
                  void run(async () => {
                    await careerWrite({
                      operation: 'link-assessment',
                      id: target,
                      revision: selectedApplication.revision,
                      assessmentId: saved.id,
                    });
                    setLinking(false);
                    setVersion((value) => value + 1);
                    setNotice('Assessment linked.');
                  });
              }}
            >
              Link assessment
            </button>
          </div>
        </CareerDialog>
      )}
      {deleting && saved && (
        <CareerDialog title="Delete saved assessment" close={() => setDeleting(false)}>
          <p>Permanently delete this assessment and remove its links from applications?</p>
          <StateMessage error={error} />
          <div className="career-actions career-submit">
            <button type="button" disabled={busy} onClick={() => setDeleting(false)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await careerWrite({
                    operation: 'delete-assessment',
                    id: saved.id,
                    revision: saved.revision,
                    confirm: true,
                  });
                  setDeleting(false);
                  setCompare('');
                  setVersion((value) => value + 1);
                  location.hash = 'job-match';
                })
              }
            >
              Delete assessment
            </button>
          </div>
        </CareerDialog>
      )}
    </div>
  );
}
