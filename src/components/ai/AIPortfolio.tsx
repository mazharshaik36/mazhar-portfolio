import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sparkles, Bot, Search, X, ArrowUp, ArrowUpRight, Mic, Square } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useVoiceDraft } from './useVoiceDraft';
import VoiceWaveform from './VoiceWaveform';
import SearchVoiceGuide from './SearchVoiceGuide';
import { EditorContent } from '@tiptap/react';
import DraftFormatting from './DraftFormatting';
import { usePortfolioEditor } from './usePortfolioEditor';
import {
  queryLimits,
  readFrames,
  type AIResponse,
  type ChatEvent,
  type Mode,
  type Evidence,
  type Turn,
} from '../../../shared/ai';

const tools = {
  chat: {
    title: 'Career Assistant',
    description: 'Ask about Mazhar’s engineering work and the evidence behind it.',
    placeholder: 'Ask about Mazhar’s professional experience…',
    action: 'Ask assistant',
    examples: [
      'What is his backend expertise?',
      'Describe his microservices experience.',
      'Where has he led technical delivery?',
      'Which projects demonstrate event-driven architecture?',
    ],
  },
  fit: {
    title: 'Role Fit Analyzer',
    description: 'Compare hiring requirements with documented experience.',
    placeholder: 'Paste a non-confidential job description...',
    action: 'Assess requirements',
    examples: ['Senior Node.js Backend Engineer', 'Technical Lead — AWS and microservices'],
  },
  search: {
    title: 'Semantic Search',
    description: 'Discover portfolio evidence using natural language.',
    placeholder: 'Search for an engineering capability...',
    action: 'Search portfolio',
    examples: [
      'Distributed systems',
      'Database performance optimization',
      'Event-driven architecture',
    ],
  },
};
type Exchange = { question: string; answer: string; sources: Evidence[]; related?: Evidence[] };
type Attempt = { mode: Mode; query: string; prior: Exchange[] };

function formatMonths(months: number | null) {
  if (months === null) return 'Duration unavailable';
  const years = Math.floor(months / 12);
  return [years ? `${years} yr` : '', months % 12 ? `${months % 12} mo` : '']
    .filter(Boolean)
    .join(' ');
}

function EvidenceLinks({ items, onNavigate }: { items: Evidence[]; onNavigate: () => void }) {
  const distinct = new Map(items.map((item) => [JSON.stringify([item.href, item.title]), item]));
  return Array.from(distinct.values(), (item) => (
    <a key={item.id} href={item.href} onClick={onNavigate}>
      {item.title}
    </a>
  ));
}

function Answer({
  answer,
  sources,
  onNavigate,
}: {
  answer: string;
  sources: Evidence[];
  onNavigate: () => void;
}) {
  const indexed = new Map(sources.map((item, index) => [item.id, { index, href: item.href }]));
  const markdown = answer.replace(/\[([\w-]+)\](?![([])/g, (literal, id: string) => {
    const citation = indexed.get(id);
    return citation ? `[Evidence ${citation.index + 1}](${citation.href})` : literal;
  });
  return (
    <div className="ai-markdown">
      <ReactMarkdown
        skipHtml
        disallowedElements={['img']}
        components={{
          a: ({ href, children }) =>
            sources.some((item) => item.href === href) ? (
              <a href={href} onClick={onNavigate}>
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

function hasDraftFormatting(text: string) {
  return /(?:^|\n)(?:#{1,3} |[-*+] |\d+\. )|\*\S[^*\n]*?\*|\[[^\]\n]+\]\([^)]+\)/.test(text);
}

function FormattedText({ text }: { text: string }) {
  return (
    <div className="ai-formatted-text">
      <ReactMarkdown
        skipHtml
        disallowedElements={['img']}
        components={{
          a: ({ href, children }) =>
            href && /^https?:\/\//i.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export default function AIPortfolio({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('chat');
  const [query, setQuery] = useState('');
  const [hasSelection, setHasSelection] = useState(false);
  const [conversation, setConversation] = useState<Exchange[]>([]);
  const [pending, setPending] = useState<Exchange | null>(null);
  const [result, setResult] = useState<AIResponse | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const scrollContent = useRef<HTMLDivElement>(null);
  const tool = tools[mode];
  const editor = usePortfolioEditor(setQuery, setHasSelection);
  const voice = useVoiceDraft((text) => {
    if (!editor) return;
    const draft = editor.getMarkdown();
    const separator = draft && !/\s$/.test(draft) ? ' ' : '';
    const remaining = queryLimits[mode] - draft.length - separator.length;
    if (remaining > 0) {
      editor
        .chain()
        .focus('end', { scrollIntoView: false })
        .insertContent({ type: 'text', text: separator + text.slice(0, remaining) })
        .run();
    }
  });
  const recording = voice.phase !== 'idle';

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!busy && !recording, false);
    editor.view.dom.setAttribute('aria-label', mode === 'fit' ? 'Job description' : 'Your query');
    editor.view.dom.setAttribute('aria-placeholder', tool.placeholder);
    editor.view.dom.setAttribute('data-placeholder', tool.placeholder);
  }, [editor, busy, mode, recording, tool.placeholder]);

  useLayoutEffect(() => {
    const panel = dialog.current;
    if (!open || !panel) return;
    panel.showModal();
    return () => panel.close();
  }, [open]);

  useEffect(() => {
    if (scrollContent.current) scrollContent.current.scrollTop = 0;
  }, [mode, result]);

  function stop(message = '') {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setPending(null);
    setNotice(message);
    setFailed(Boolean(message));
  }

  function stopGeneration() {
    stop('Request stopped.');
    editor?.commands.focus(undefined, { scrollIntoView: false });
  }

  function dismiss() {
    setHasSelection(false);
    voice.cancel();
    if (active.current) stop('Request stopped.');
    dialog.current?.close();
    onClose();
  }

  function clear() {
    setHasSelection(false);
    voice.cancel();
    stop();
    attempt.current = null;
    setConversation([]);
    setResult(null);
    editor?.commands.clearContent();
    editor?.commands.focus(undefined, { scrollIntoView: false });
  }

  async function submit(next: Attempt) {
    if (active.current || !next.query.trim()) return;
    voice.cancel();
    const controller = new AbortController();
    active.current = controller;
    attempt.current = next;
    setFailed(false);
    setBusy(true);
    setNotice('');
    setResult(null);
    if (next.mode === 'chat') {
      setConversation(next.prior);
      setPending({ question: next.query, answer: '', sources: [] });
    }
    try {
      const history = next.prior.slice(-3).flatMap(({ question, answer }): Turn[] => [
        { role: 'user', text: question },
        { role: 'assistant', text: answer.slice(0, 6000) },
      ]);
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: next.mode,
          query: next.query,
          history: next.mode === 'chat' ? history : [],
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]),
      });
      if (active.current !== controller) return;
      const contentType = response.headers.get('content-type') ?? '';
      if (!response.ok || next.mode !== 'chat' || contentType.includes('application/json')) {
        if (!contentType.includes('application/json')) {
          throw new Error(
            response.status === 404 || response.status === 405
              ? 'The AI endpoint is unavailable on this server. For local AI, use npm run dev.'
              : 'The AI endpoint returned an unexpected response.'
          );
        }
        const data = (await response.json()) as AIResponse;
        if (!response.ok) throw new Error(data.error || 'AI request failed.');
        if (active.current === controller) {
          setResult(data);
          setNotice(data.assessment ? 'Role assessment ready.' : 'Portfolio results ready.');
        }
      } else {
        if (
          !response.body ||
          !response.headers.get('content-type')?.includes('application/x-ndjson')
        )
          throw new Error('The assistant returned an unexpected response.');
        let answer = '';
        let sources: Evidence[] | undefined;
        let related: Evidence[] | undefined;
        for await (const frame of readFrames(response.body, '\n')) {
          if (active.current !== controller) return;
          if (!frame.trim()) continue;
          const event = JSON.parse(frame) as ChatEvent;
          if ('error' in event) throw new Error(event.error);
          if ('fallback' in event) {
            setResult(event.fallback);
            setNotice('Portfolio results ready.');
            return;
          }
          if ('sources' in event) {
            sources = event.sources;
            related = event.related;
          }
          if ('delta' in event) {
            answer += event.delta;
            setPending({ question: next.query, answer, sources: [] });
          }
        }
        if (!sources || !answer.trim()) throw new Error('The response was interrupted.');
        if (active.current !== controller) return;
        setConversation([...next.prior, { question: next.query, answer, sources, related }]);
        setNotice('Answer ready.');
      }
    } catch (error) {
      if (active.current !== controller) return;
      setFailed(true);
      setNotice(
        error instanceof Error && error.name === 'Error' && !(error instanceof SyntaxError)
          ? error.message
          : 'Unable to complete the request. Please retry.'
      );
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
        setPending(null);
      }
    }
  }

  const latest = conversation.at(-1);
  const hasOutput = Boolean(result || pending || (mode === 'chat' && latest));
  const ModeIcon = mode === 'chat' ? Bot : mode === 'fit' ? Sparkles : Search;
  const introduction = (
    <div className={hasOutput ? 'ai-intro ai-intro-compact' : 'ai-intro'}>
      <span className="ai-mode-icon">
        <ModeIcon size={24} aria-hidden="true" />
      </span>
      <div>
        <h3>{tool.title}</h3>
        <p>{tool.description}</p>
      </div>
    </div>
  );
  return (
    <dialog
      ref={dialog}
      id="ai-workspace"
      className="ai-panel"
      aria-labelledby="ai-title"
      onCancel={(event) => {
        event.preventDefault();
        if (voice.phase === 'listening') {
          voice.toggle();
          return;
        }
        if (voice.phase !== 'finishing') dismiss();
      }}
    >
      <header className="ai-header">
        <div className="ai-brand">
          <span className="ai-brand-icon">
            <Sparkles size={18} aria-hidden="true" />
          </span>
          <h2 id="ai-title">Explore with AI</h2>
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close AI workspace"
          onClick={dismiss}
        >
          <X size={21} aria-hidden="true" />
        </button>
      </header>
      <nav className="ai-tabs" aria-label="AI tools">
        {(['chat', 'fit', 'search'] as const).map((item) => {
          const Icon = item === 'chat' ? Bot : item === 'fit' ? Sparkles : Search;
          return (
            <button
              key={item}
              className="dialog-selection"
              aria-pressed={mode === item}
              aria-label={item === 'chat' ? 'Ask AI' : item === 'fit' ? 'Role fit' : 'Search'}
              onClick={() => {
                if (item === mode) return;
                setHasSelection(false);
                voice.cancel();
                stop();
                attempt.current = null;
                setMode(item);
                editor?.commands.clearContent();
                setResult(null);
              }}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{item === 'chat' ? 'Ask AI' : item === 'fit' ? 'Role fit' : 'Search'}</span>
            </button>
          );
        })}
      </nav>
      <div className="ai-main">
        {hasOutput && <div className="ai-mode-heading">{introduction}</div>}
        <div
          ref={scrollContent}
          className="ai-content"
          tabIndex={0}
          aria-label={tool.title + ' content'}
        >
          {!hasOutput && introduction}
          {!hasOutput && !busy && (
            <div className="ai-suggestions" aria-label="Suggested prompts">
              {tool.examples.map((example) => (
                <button
                  key={example}
                  onClick={() => {
                    editor?.commands.setContent({
                      type: 'doc',
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: example }] }],
                    });
                    editor?.commands.focus(undefined, { scrollIntoView: false });
                  }}
                >
                  {example}
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          )}
          {mode === 'chat' &&
            conversation.map((item, index) => (
              <article className="ai-answer ai-exchange" key={index}>
                {hasDraftFormatting(item.question) ? (
                  <div className="ai-question-format">
                    <FormattedText text={item.question} />
                  </div>
                ) : (
                  <h4>{item.question}</h4>
                )}
                <Answer answer={item.answer} sources={item.sources} onNavigate={dismiss} />
                {!!item.sources.length && (
                  <div className="ai-result">
                    <strong>Portfolio evidence</strong>
                    <EvidenceLinks items={item.sources} onNavigate={dismiss} />
                  </div>
                )}
                {!item.sources.length && (
                  <div className="ai-result">
                    <p>The answer did not include a verified citation.</p>
                    {!!item.related?.length && (
                      <>
                        <strong>Related portfolio entries</strong>
                        <EvidenceLinks items={item.related} onNavigate={dismiss} />
                      </>
                    )}
                  </div>
                )}
              </article>
            ))}
          {pending && (
            <article className="ai-answer">
              {hasDraftFormatting(pending.question) ? (
                <div className="ai-question-format">
                  <FormattedText text={pending.question} />
                </div>
              ) : (
                <h4>{pending.question}</h4>
              )}
              <div className="ai-stream-text">{pending.answer}</div>
            </article>
          )}
          {result?.assessment && (
            <section className="ai-answer" aria-label="Role assessment">
              <h4>Recruiter summary</h4>
              <p>{result.assessment.summary}</p>
              {!!result.assessment.engineeringRoles?.length && (
                <details className="ai-role-coverage" open>
                  <summary>Engineering roles and projects</summary>
                  {result.assessment.engineeringRoles.map(
                    ({ company, role, project, period, description }) => (
                      <article className="ai-result" key={company + period}>
                        <strong>
                          {company} · {project}
                        </strong>
                        <p>
                          {role} · {period}
                        </p>
                        <p>{description}</p>
                      </article>
                    )
                  )}
                </details>
              )}
              <h4>Documented experience</h4>
              <dl className="ai-durations">
                {result.assessment.durations.map(({ label, months }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{formatMonths(months)}</dd>
                  </div>
                ))}
              </dl>
              <p>
                Calendar months include the recorded start and end months. Overlaps count once per
                category. Leadership work is documented, but its dates are unavailable.
              </p>
              {result.assessment.requirements.map((item, index) => (
                <article className="ai-result" key={index}>
                  <span className="ai-match" data-status={item.status}>
                    {item.status}
                  </span>
                  <strong>{item.requirement}</strong>
                  <p>{item.explanation}</p>
                  <EvidenceLinks
                    items={(result.sources ?? []).filter(({ id }) => item.sourceIds.includes(id))}
                    onNavigate={dismiss}
                  />
                </article>
              ))}
            </section>
          )}
          {open && mode === 'search' && result?.results && (
            <SearchVoiceGuide
              key={String(recording)}
              results={result.results}
              notice={result.answer}
              recording={recording}
            />
          )}
          {result?.results && (
            <section
              className="ai-answer"
              aria-label={mode === 'search' ? 'Search results' : 'Related portfolio results'}
            >
              <h4>Portfolio results</h4>
              {result.answer && <p>{result.answer}</p>}
              {!result.results.length && (
                <p>
                  No relevant evidence found. Try a technology, project or engineering
                  responsibility.
                </p>
              )}
              {result.results.map((item) => (
                <article className="ai-result" key={item.id}>
                  <EvidenceLinks items={[item]} onNavigate={dismiss} />
                  <p>{item.excerpt}</p>
                </article>
              ))}
            </section>
          )}
        </div>
      </div>
      <div className="ai-composer">
        <div className="ai-notice" role="status">
          {busy ? 'Working with Gemini…' : notice}
        </div>
        <div className="ai-actions">
          {!busy && notice && failed && (
            <button
              onClick={() => {
                if (attempt.current) void submit(attempt.current);
              }}
            >
              Retry
            </button>
          )}
          {mode === 'chat' && latest && !busy && (
            <>
              <button
                onClick={() =>
                  void navigator.clipboard.writeText(latest.answer).then(
                    () => setNotice('Answer copied.'),
                    () => setNotice('Clipboard unavailable.')
                  )
                }
              >
                Copy answer
              </button>
              <button
                onClick={() =>
                  void submit({ mode, query: latest.question, prior: conversation.slice(0, -1) })
                }
              >
                Regenerate
              </button>
            </>
          )}
          {mode === 'chat' && (latest || busy || notice) && (
            <button onClick={clear}>Clear conversation</button>
          )}
        </div>
        <form
          data-recording={recording || undefined}
          onSubmit={(event) => {
            event.preventDefault();
            const submittedQuery = editor?.getMarkdown().trim() ?? '';
            if (active.current || voice.phase !== 'idle' || !submittedQuery) return;
            if (submittedQuery.length > queryLimits[mode]) {
              setNotice(
                `Shorten your draft to ${queryLimits[mode].toLocaleString()} characters before sending.`
              );
              setFailed(false);
              return;
            }
            editor?.commands.clearContent();
            setHasSelection(false);
            void submit({
              mode,
              query: submittedQuery,
              prior: mode === 'chat' ? conversation : [],
            });
          }}
        >
          {hasSelection && editor && !recording && !busy && <DraftFormatting editor={editor} />}
          <EditorContent
            editor={editor}
            hidden={recording}
            className="ai-editor-wrap"
            data-empty={query.trim() ? undefined : true}
          />
          {recording && (
            <>
              <div className="ai-voice-control ai-cancel-control">
                <button
                  className="dialog-action ai-cancel-voice"
                  type="button"
                  aria-label="Cancel dictation"
                  onClick={() => {
                    voice.cancel();
                    requestAnimationFrame(() =>
                      editor?.commands.focus(undefined, { scrollIntoView: false })
                    );
                  }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
                <span className="ai-voice-tooltip" aria-hidden="true">
                  Cancel dictation
                </span>
              </div>
              <VoiceWaveform listening={voice.phase === 'listening'} />
            </>
          )}
          <div className="ai-composer-controls">
            {voice.supported && (
              <div className="ai-voice-control">
                <button
                  className="dialog-action ai-voice-button"
                  type="button"
                  aria-label={voice.phase === 'listening' ? 'Stop dictation' : 'Use voice typing'}
                  aria-keyshortcuts={voice.phase === 'listening' ? 'Escape' : undefined}
                  title={
                    voice.phase === 'idle'
                      ? 'Dictate using your browser’s speech recognition'
                      : undefined
                  }
                  aria-pressed={voice.phase !== 'idle'}
                  disabled={busy || voice.phase === 'finishing'}
                  onClick={() => {
                    setHasSelection(false);
                    voice.toggle();
                  }}
                >
                  {voice.phase === 'listening' ? (
                    <Square size={13} fill="currentColor" aria-hidden="true" />
                  ) : (
                    <Mic size={16} aria-hidden="true" />
                  )}
                </button>
                {voice.phase === 'listening' && (
                  <span className="ai-voice-tooltip" aria-hidden="true">
                    Stop dictation <kbd>Esc</kbd>
                  </span>
                )}
              </div>
            )}
            <button
              className="dialog-action ai-send-button"
              disabled={!busy && (recording || !query.trim())}
              type={busy ? 'button' : 'submit'}
              aria-label={busy ? 'Stop generation' : tool.action}
              title={busy ? 'Stop generation' : tool.action}
              onClick={busy ? stopGeneration : undefined}
            >
              {busy ? (
                <Square size={13} fill="currentColor" aria-hidden="true" />
              ) : (
                <ArrowUp size={19} strokeWidth={2.5} aria-hidden="true" />
              )}
            </button>
          </div>
        </form>
        {voice.supported && (
          <div className="ai-voice-status" aria-live="polite">
            {voice.phase === 'finishing' ? 'Transcribing…' : voice.message}
          </div>
        )}
        <footer className="ai-footer">
          <strong>Powered by Google Gemini</strong>
          <small>
            Queries and recent chat turns are sent to Google. Use public, non-confidential
            information and verify AI answers against the linked evidence.
          </small>
        </footer>
      </div>
    </dialog>
  );
}
