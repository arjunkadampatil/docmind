import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Message } from '../chat';
import { linkCitations, parseCitations } from '../lib/citations';
import type { ChunkRecord } from '../lib/store';
import { useLibrary } from '../library';

const sourceLabel = (title: string, c: ChunkRecord) =>
  `${title}${c.page ? `, p. ${c.page}${c.pageEnd && c.pageEnd !== c.page ? `-${c.pageEnd}` : ''}` : c.heading ? ` › ${c.heading}` : ''}`;

export default function Answer({ message, onCite }: { message: Message; onCite: (chunk: ChunkRecord, n: number) => void }) {
  const { docs } = useLibrary();
  const [copied, setCopied] = useState(false);
  const sources = message.sources ?? [];
  const title = (id: string) => docs.find((d) => d.id === id)?.title ?? 'Removed document';
  const cited = parseCitations(message.text, sources.length);

  async function copy() {
    const refs = cited.map((n) => `[${n}] ${sourceLabel(title(sources[n - 1].docId), sources[n - 1])}`).join('\n');
    await navigator.clipboard.writeText(refs ? `${message.text}\n\nSources:\n${refs}` : message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div>
      {message.status === 'retrieving' && (
        <p className="text-sm muted" role="status">
          Searching your documents…
        </p>
      )}
      {message.status === 'streaming' && !message.text && (
        <p className="text-sm muted" role="status">
          Found {sources.length} passages. Writing the answer…
        </p>
      )}
      {message.text && (
        <div className="prose-answer text-[0.95rem] leading-relaxed" data-testid="answer">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href, children }) => {
                const m = href?.match(/^#cite-(\d+)$/);
                if (m) {
                  const n = Number(m[1]);
                  return (
                    <button
                      type="button"
                      className="mx-0.5 inline-flex min-w-6 items-center justify-center rounded-md bg-primary-soft px-1 align-baseline text-xs font-semibold text-primary no-underline hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                      onClick={() => onCite(sources[n - 1], n)}
                      aria-label={`Source ${n}: ${sourceLabel(title(sources[n - 1].docId), sources[n - 1])}`}
                      data-testid="citation"
                    >
                      {n}
                    </button>
                  );
                }
                return (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                );
              },
            }}
          >
            {linkCitations(message.text, sources.length)}
          </Markdown>
          {message.status === 'streaming' && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" aria-hidden="true" />}
        </div>
      )}
      {message.status === 'error' && (
        <p className="mt-2 rounded-card bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" role="alert">
          {message.error}
        </p>
      )}
      {sources.length > 0 && message.status !== 'retrieving' && (
        <details className="mt-3 text-sm" open={message.status === 'done' && cited.length > 0}>
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide muted">
            Sources ({cited.length ? `${cited.length} cited of ${sources.length} retrieved` : `${sources.length} retrieved`})
          </summary>
          <ol className="mt-2 space-y-1">
            {sources.map((c, i) => (
              <li key={c.id} className="flex gap-2">
                <span className={`w-5 shrink-0 text-right tabular-nums ${cited.includes(i + 1) ? 'font-semibold text-primary dark:text-indigo-300' : 'muted'}`}>{i + 1}.</span>
                <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => onCite(c, i + 1)}>
                  {sourceLabel(title(c.docId), c)}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
      {message.status === 'done' && message.text && (
        <button type="button" className="mt-2 text-xs font-medium muted hover:text-slate-900 dark:hover:text-white" onClick={copy}>
          {copied ? 'Copied' : 'Copy answer'}
        </button>
      )}
    </div>
  );
}
