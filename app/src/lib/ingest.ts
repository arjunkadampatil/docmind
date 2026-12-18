import { chunkPages, type PageText } from './chunk';
import type { DocKind } from './parse';
import type { ChunkRecord, DocRecord } from './store';

export type Embed = (texts: string[]) => Promise<number[][]>;

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Turns parsed pages into a document record plus embedded chunks, ready to save. onProgress gets 0..1.
export async function buildDocument(
  input: { title: string; kind: DocKind; pages: PageText[]; source?: string; sample?: boolean; id?: string },
  embed: Embed,
  onProgress?: (p: number) => void,
): Promise<{ doc: DocRecord; chunks: ChunkRecord[] }> {
  const id = input.id ?? newId();
  const parts = chunkPages(input.pages);
  if (!parts.length) throw new Error('No text to index.');
  const vectors: number[][] = [];
  const BATCH = 8;
  for (let i = 0; i < parts.length; i += BATCH) {
    vectors.push(...(await embed(parts.slice(i, i + BATCH).map((c) => (c.heading ? `${c.heading}\n${c.text}` : c.text)))));
    onProgress?.(Math.min(1, (i + BATCH) / parts.length));
  }
  const pageNumbers = input.pages.map((p) => p.page).filter((p): p is number => p !== null);
  return {
    doc: {
      id,
      title: input.title,
      kind: input.kind,
      source: input.source,
      sample: input.sample,
      pages: pageNumbers.length ? Math.max(...pageNumbers) : null,
      chunkCount: parts.length,
      chars: input.pages.reduce((n, p) => n + p.text.length, 0),
      addedAt: Date.now(),
    },
    chunks: parts.map((c, i) => ({ id: `${id}:${c.index}`, docId: id, index: c.index, text: c.text, page: c.page, pageEnd: c.pageEnd, heading: c.heading, vector: Float32Array.from(vectors[i]) })),
  };
}
