import { approxTokens } from './text';

export interface PageText { page: number | null; text: string }
export interface Chunk { index: number; text: string; page: number | null; pageEnd: number | null; heading: string | null }

export const CHUNK_TOKENS = 500;
export const OVERLAP_TOKENS = 80;
const SEPARATORS = ['\n\n', '\n', '. ', ' '];

interface Span { start: number; end: number }

// Recursive character splitting: try paragraph breaks first, then lines, sentences and words, until every
// piece fits; pieces are then packed into chunks with an overlap carried over from the previous chunk.
function split(text: string, span: Span, maxChars: number, level = 0): Span[] {
  if (span.end - span.start <= maxChars) return [span];
  const sep = SEPARATORS[level];
  if (!sep) {
    const out: Span[] = [];
    for (let s = span.start; s < span.end; s += maxChars) out.push({ start: s, end: Math.min(span.end, s + maxChars) });
    return out;
  }
  const parts: Span[] = [];
  let s = span.start;
  let i = text.indexOf(sep, s);
  while (i !== -1 && i < span.end) {
    parts.push({ start: s, end: i + sep.length });
    s = i + sep.length;
    i = text.indexOf(sep, s);
  }
  if (s < span.end) parts.push({ start: s, end: span.end });
  if (parts.length === 1) return split(text, span, maxChars, level + 1);
  return parts.flatMap((p) => split(text, p, maxChars, level + 1));
}

export function chunkPages(pages: PageText[], chunkTokens = CHUNK_TOKENS, overlapTokens = OVERLAP_TOKENS): Chunk[] {
  const maxChars = chunkTokens * 4;
  const overlapChars = overlapTokens * 4;
  // Join pages, remembering where each one starts so a chunk can report its page range.
  let text = '';
  const starts: Array<{ at: number; page: number | null }> = [];
  for (const p of pages) {
    const t = p.text.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (!t) continue;
    if (text) text += '\n\n';
    starts.push({ at: text.length, page: p.page });
    text += t;
  }
  const pageAt = (pos: number) => {
    let page: number | null = null;
    for (const s of starts) if (s.at <= pos) page = s.page;
    return page;
  };
  const headings = [...text.matchAll(/^#{1,4} +(.+)$/gm)].map((m) => ({ at: m.index ?? 0, title: m[1].trim() }));
  const headingAt = (pos: number) => headings.filter((h) => h.at <= pos).at(-1)?.title ?? null;

  const pieces = split(text, { start: 0, end: text.length }, maxChars);
  const chunks: Chunk[] = [];
  let i = 0;
  while (i < pieces.length) {
    let j = i;
    while (j + 1 < pieces.length && pieces[j + 1].end - pieces[i].start <= maxChars) j++;
    const start = pieces[i].start;
    const end = pieces[j].end;
    const body = text.slice(start, end).trim();
    if (body) {
      // Start the chunk at its first non-blank character so the page lookup is exact.
      const first = start + (text.slice(start, end).length - text.slice(start, end).trimStart().length);
      chunks.push({ index: chunks.length, text: body, page: pageAt(first), pageEnd: pageAt(end - 1), heading: headingAt(first) });
    }
    if (j + 1 >= pieces.length) break;
    // Next chunk begins at the earliest piece that still lies within the overlap window.
    let next = j + 1;
    while (next - 1 > i && end - pieces[next - 1].start <= overlapChars) next--;
    i = next;
  }
  return chunks;
}

export { approxTokens };
