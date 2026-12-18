import { useId, useRef, useState, type FormEvent } from 'react';
import { useChat } from '../chat';
import { useLibrary } from '../library';
import type { DocRecord } from '../lib/store';

const KIND_LABEL: Record<DocRecord['kind'], string> = { pdf: 'PDF', docx: 'DOCX', md: 'Markdown', txt: 'Text', url: 'Web page' };

function DocItem({ doc }: { doc: DocRecord }) {
  const { remove } = useLibrary();
  const { summarize, quiz, busy, settings, setSettings } = useChat();
  const scoped = settings.scope === doc.id;
  return (
    <li className="rounded-card border border-slate-200 p-3 dark:border-slate-800" data-testid="doc-item">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold leading-snug">{doc.title}</p>
          <p className="mt-0.5 text-xs muted">
            {KIND_LABEL[doc.kind]}
            {doc.pages ? ` · ${doc.pages} pages` : ''} · <span data-testid="chunk-count">{doc.chunkCount} chunks</span>
            {doc.sample && ' · sample'}
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
          onClick={() => {
            if (scoped) setSettings({ ...settings, scope: null });
            remove(doc.id);
          }}
          aria-label={`Delete ${doc.title}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
          </svg>
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className="btn btn-ghost min-h-8 px-2.5 py-1 text-xs" disabled={busy} onClick={() => summarize(doc.id)}>
          Summarize
        </button>
        <button type="button" className="btn btn-ghost min-h-8 px-2.5 py-1 text-xs" disabled={busy} onClick={() => quiz(doc.id)}>
          10 quiz questions
        </button>
        <button
          type="button"
          aria-pressed={scoped}
          className={`btn min-h-8 px-2.5 py-1 text-xs ${scoped ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSettings({ ...settings, scope: scoped ? null : doc.id })}
        >
          {scoped ? 'Asking this doc only' : 'Ask only this doc'}
        </button>
      </div>
    </li>
  );
}

export default function Sidebar() {
  const { docs, jobs, addFile, addUrl, restoreSamples, dismissJob, ready } = useLibrary();
  const [url, setUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const chunks = docs.reduce((n, d) => n + d.chunkCount, 0);

  const onFiles = (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) addFile(f);
    if (input.current) input.current.value = '';
  };
  const onUrl = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    addUrl(url.trim());
    setUrl('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFiles(e.dataTransfer.files);
        }}
        className={`rounded-card border-2 border-dashed p-4 text-center text-sm ${dragging ? 'border-primary bg-primary-soft dark:bg-indigo-500/10' : 'border-slate-300 dark:border-slate-700'}`}
      >
        <label htmlFor={`${id}-file`} className="btn btn-primary w-full cursor-pointer">
          Add documents
        </label>
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          multiple
          accept=".pdf,.docx,.md,.markdown,.txt,application/pdf,text/plain,text/markdown"
          className="sr-only"
          onChange={(e) => onFiles(e.target.files)}
          data-testid="file-input"
        />
        <p className="mt-2 text-xs muted">PDF, DOCX, Markdown or text. Indexed in your browser.</p>
      </div>

      <form onSubmit={onUrl} className="flex gap-2">
        <label htmlFor={`${id}-url`} className="sr-only">
          Web page URL to import
        </label>
        <input id={`${id}-url`} type="url" className="field min-w-0 flex-1" placeholder="https://… import a web page" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn btn-ghost px-3">
          Import
        </button>
      </form>

      {jobs.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.id} className="rounded-card bg-slate-100 p-3 text-xs dark:bg-slate-800">
              <p className="break-words font-medium">{j.label}</p>
              {j.error ? (
                <div className="mt-1 flex items-start justify-between gap-2 text-rose-700 dark:text-rose-300" role="alert">
                  <span>{j.error}</span>
                  <button type="button" className="underline" onClick={() => dismissJob(j.id)}>
                    Dismiss
                  </button>
                </div>
              ) : (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(j.progress * 100)} aria-label={j.label}>
                  <div className="h-full rounded-full bg-primary transition-[width] dark:bg-indigo-400" style={{ width: `${Math.max(4, j.progress * 100)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby={`${id}-docs`}>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id={`${id}-docs`} className="text-sm font-semibold">
            Your documents ({docs.length})
          </h2>
          <span className="text-xs muted">{chunks} chunks indexed</span>
        </div>
        {ready && docs.length === 0 && jobs.length === 0 ? (
          <div className="rounded-card bg-slate-100 p-3 text-sm dark:bg-slate-800">
            <p className="muted">No documents yet.</p>
            <button type="button" className="mt-2 text-sm font-medium text-primary underline dark:text-indigo-300" onClick={() => restoreSamples()}>
              Load the 3 sample documents
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {docs.map((d) => (
              <DocItem key={d.id} doc={d} />
            ))}
          </ul>
        )}
        {docs.length > 0 && !docs.some((d) => d.sample) && (
          <button type="button" className="mt-3 text-xs font-medium text-primary underline dark:text-indigo-300" onClick={() => restoreSamples()}>
            Restore sample documents
          </button>
        )}
      </section>
    </div>
  );
}
