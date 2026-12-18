import { useEffect, useRef } from 'react';
import { escapeRegExp } from '../lib/highlight';
import type { ChunkRecord } from '../lib/store';
import { useLibrary } from '../library';

// Shows the exact chunk a citation points to, with its page number highlighted and the question's terms marked.
export default function ChunkViewer({ chunk, n, terms, onClose }: { chunk: ChunkRecord | null; n: number; terms: string[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { docs } = useLibrary();
  const doc = chunk ? docs.find((d) => d.id === chunk.docId) : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (chunk && !d.open) d.showModal();
    if (!chunk && d.open) d.close();
  }, [chunk]);

  const pattern = terms.length ? new RegExp(`\\b((?:${terms.map(escapeRegExp).join('|')})\\w*)`, 'gi') : null;
  const parts = chunk && pattern ? chunk.text.split(pattern) : chunk ? [chunk.text] : [];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(44rem,calc(100vw-1.5rem))] rounded-card border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      aria-labelledby="chunk-title"
    >
      {chunk && (
        <div className="flex max-h-[80vh] flex-col">
          <div className="flex items-start gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary-soft text-sm font-bold text-primary dark:bg-indigo-500/15 dark:text-indigo-300">{n}</span>
            <div className="min-w-0 flex-1">
              <h2 id="chunk-title" className="break-words text-base font-semibold">
                {doc?.title ?? 'Removed document'}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs muted">
                {chunk.page !== null && (
                  <mark className="rounded-md bg-accent/20 px-2 py-0.5 font-semibold text-accent-ink dark:bg-accent/25 dark:text-cyan-200" data-testid="chunk-page">
                    Page {chunk.page}
                    {chunk.pageEnd && chunk.pageEnd !== chunk.page ? `-${chunk.pageEnd}` : ''}
                  </mark>
                )}
                {chunk.heading && <span>Section: {chunk.heading}</span>}
                <span>
                  Chunk {chunk.index + 1}
                  {doc ? ` of ${doc.chunkCount}` : ''}
                </span>
              </p>
            </div>
            <button type="button" className="btn btn-ghost h-9 w-9 px-0" onClick={onClose} aria-label="Close source">
              ✕
            </button>
          </div>
          <div className="overflow-y-auto whitespace-pre-wrap p-4 text-sm leading-relaxed" data-testid="chunk-text">
            {parts.map((p, i) =>
              i % 2 === 1 ? (
                <mark key={i} className="rounded bg-amber-100 px-0.5 text-inherit dark:bg-amber-400/25">
                  {p}
                </mark>
              ) : (
                <span key={i}>{p}</span>
              ),
            )}
          </div>
          {doc?.source && /^https?:/.test(doc.source) && (
            <p className="border-t border-slate-200 p-3 text-xs muted dark:border-slate-700">
              Source:{' '}
              <a className="underline" href={doc.source} target="_blank" rel="noopener noreferrer">
                {doc.source}
              </a>
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
