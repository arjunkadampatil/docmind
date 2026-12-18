import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import ChunkViewer from '../components/ChunkViewer';
import { PrivacyNote } from '../components/Layout';
import Sidebar from '../components/Sidebar';
import { useChat } from '../chat';
import { SAMPLE_QUESTIONS } from '../data/samples';
import { highlightTerms } from '../lib/highlight';
import type { Mode } from '../lib/retrieve';
import type { ChunkRecord } from '../lib/store';
import { useLibrary } from '../library';
import { useModelStatus } from '../ml/useModel';

// Markdown rendering is only needed once there is an answer, so it loads on demand.
const Answer = lazy(() => import('../components/Answer'));

function ModelLine() {
  const s = useModelStatus();
  if (s.state === 'loading')
    return (
      <span role="status">
        Loading the search model in your browser{s.progress > 0 ? ` (${Math.round(s.progress * 100)}%)` : ''}… first visit only.
      </span>
    );
  if (s.state === 'error') return <span className="text-rose-700 dark:text-rose-300">Search model failed to load; using keyword search only.</span>;
  return null;
}

export default function Chat() {
  const { messages, busy, ask, stop, clear, settings, setSettings } = useChat();
  const { docs, jobs } = useLibrary();
  const [q, setQ] = useState('');
  const [viewing, setViewing] = useState<{ chunk: ChunkRecord; n: number; terms: string[] } | null>(null);
  const [showDocs, setShowDocs] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const id = useId();
  const scopeTitle = settings.scope ? docs.find((d) => d.id === settings.scope)?.title : null;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!q.trim() || busy) return;
    ask(q.trim());
    setQ('');
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) submit(e);
  };
  const questionFor = (i: number) => {
    for (let j = i; j >= 0; j--) if (messages[j].role === 'user') return messages[j].text;
    return '';
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_1fr]">
      <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto" aria-label="Documents">
        <button
          type="button"
          className="btn btn-ghost w-full justify-between lg:hidden"
          aria-expanded={showDocs}
          aria-controls={`${id}-docs`}
          onClick={() => setShowDocs(!showDocs)}
        >
          <span>Documents ({docs.length})</span>
          <span aria-hidden="true">{showDocs ? '▴' : '▾'}</span>
        </button>
        <div id={`${id}-docs`} className={`${showDocs ? 'mt-3 block' : 'hidden'} lg:block`}>
          <Sidebar />
        </div>
      </aside>

      <section className="flex min-h-[70vh] min-w-0 flex-col" aria-labelledby={`${id}-h`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 id={`${id}-h`} className="text-2xl font-bold">
            Chat with your documents
          </h1>
          {messages.length > 0 && (
            <button type="button" className="btn btn-ghost min-h-8 px-3 py-1 text-xs" onClick={clear} disabled={busy}>
              New chat
            </button>
          )}
        </div>

        <div className="flex-1 space-y-5" aria-live="polite">
          {messages.length === 0 && (
            <div className="card">
              <p className="muted">
                Ask anything about your documents. Answers come only from your files, with numbered citations you can click to see the exact passage and page.
              </p>
              {jobs.length > 0 && docs.length === 0 && <p className="mt-3 text-sm muted">Preparing the sample documents…</p>}
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide muted">Try a sample question</p>
              <ul className="mt-2 flex flex-col gap-2">
                {SAMPLE_QUESTIONS.map((s) => (
                  <li key={s}>
                    <button type="button" className="btn btn-ghost w-full justify-start text-left font-normal" onClick={() => ask(s)} disabled={busy || docs.length === 0}>
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-card rounded-br-sm bg-primary px-4 py-2.5 text-white" data-testid="user-message">
                  {m.text}
                </p>
              </div>
            ) : (
              <div key={m.id} className="card max-w-full">
                <Suspense fallback={<p className="text-sm muted">Loading…</p>}>
                  <Answer message={m} onCite={(chunk, n) => setViewing({ chunk, n, terms: highlightTerms(questionFor(i)) })} />
                </Suspense>
              </div>
            ),
          )}
          <div ref={end} />
        </div>

        <form onSubmit={submit} className="sticky bottom-0 mt-6 border-t border-slate-200 bg-slate-50/95 pb-3 pt-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
          {scopeTitle && (
            <p className="mb-2 text-xs">
              Asking only <strong>{scopeTitle}</strong>.{' '}
              <button type="button" className="underline" onClick={() => setSettings({ ...settings, scope: null })}>
                Search all documents
              </button>
            </p>
          )}
          <div className="flex items-end gap-2">
            <label htmlFor={`${id}-q`} className="sr-only">
              Your question
            </label>
            <textarea
              id={`${id}-q`}
              rows={2}
              className="field min-h-12 flex-1 resize-y"
              placeholder={docs.length ? 'Ask a question about your documents…' : 'Add a document to start…'}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              maxLength={1000}
            />
            {busy ? (
              <button type="button" className="btn btn-ghost" onClick={stop}>
                Stop
              </button>
            ) : (
              <button type="submit" className="btn btn-primary" disabled={!q.trim() || docs.length === 0}>
                Ask
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs muted">
            <label className="flex items-center gap-1.5">
              Search
              <select
                className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                value={settings.mode}
                onChange={(e) => setSettings({ ...settings, mode: e.target.value as Mode })}
              >
                <option value="hybrid">Hybrid (BM25 + vectors)</option>
                <option value="vector">Vectors only</option>
                <option value="bm25">BM25 only</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="h-3.5 w-3.5 accent-primary" checked={settings.mmr} onChange={(e) => setSettings({ ...settings, mmr: e.target.checked })} />
              Diverse passages (MMR)
            </label>
            <ModelLine />
          </div>
          <PrivacyNote className="mt-2" />
        </form>
      </section>

      <ChunkViewer chunk={viewing?.chunk ?? null} n={viewing?.n ?? 0} terms={viewing?.terms ?? []} onClose={() => setViewing(null)} />
    </div>
  );
}
