import { BM25, type Scored } from './bm25';
import { mmr, rrf, vectorSearch } from './fusion';

export interface IndexedChunk { id: string; docId: string; text: string; vector: ArrayLike<number> }
export type Mode = 'bm25' | 'vector' | 'hybrid';

export const TOP_K = 6;
const CANDIDATES = 20;

export class SearchIndex {
  private bm25: BM25;
  private vectors: Map<string, ArrayLike<number>>;
  private byId: Map<string, IndexedChunk>;
  constructor(readonly chunks: IndexedChunk[]) {
    this.bm25 = new BM25(chunks);
    this.vectors = new Map(chunks.map((c) => [c.id, c.vector]));
    this.byId = new Map(chunks.map((c) => [c.id, c]));
  }

  // Ranked chunk ids. Hybrid fuses the BM25 and vector top-20 lists with RRF; MMR then re-ranks for diversity.
  search(query: string, queryVector: ArrayLike<number> | null, opts: { mode?: Mode; k?: number; useMmr?: boolean; docIds?: string[] } = {}): string[] {
    const { mode = 'hybrid', k = TOP_K, useMmr = false, docIds } = opts;
    const allowed = docIds ? new Set(docIds) : null;
    const keep = (list: Scored[]) => (allowed ? list.filter((s) => allowed.has(this.chunk(s.id)!.docId)) : list);
    const pool = allowed ? this.chunks.filter((c) => allowed.has(c.docId)) : this.chunks;
    const lexical = keep(this.bm25.search(query, allowed ? this.chunks.length : CANDIDATES)).slice(0, CANDIDATES);
    const semantic = queryVector ? vectorSearch(queryVector, pool, CANDIDATES) : [];
    let ranked: Scored[];
    if (mode === 'bm25' || !queryVector) ranked = lexical;
    else if (mode === 'vector') ranked = semantic;
    else ranked = rrf([lexical, semantic]);
    if (useMmr) return mmr(ranked.slice(0, CANDIDATES), this.vectors, k);
    return ranked.slice(0, k).map((s) => s.id);
  }

  chunk(id: string) {
    return this.byId.get(id);
  }
}
