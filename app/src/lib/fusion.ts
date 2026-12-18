import type { Scored } from './bm25';

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// Brute-force cosine search; vectors are L2-normalised so cosine is a dot product.
export function vectorSearch(query: ArrayLike<number>, items: Array<{ id: string; vector: ArrayLike<number> }>, k = 20): Scored[] {
  return items
    .map((it) => ({ id: it.id, score: dot(query, it.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

// Reciprocal Rank Fusion: score(d) = sum over lists of 1 / (k + rank(d)), ranks starting at 1.
export function rrf(lists: Scored[][], k = 60): Scored[] {
  const scores = new Map<string, number>();
  for (const list of lists) list.forEach((s, i) => scores.set(s.id, (scores.get(s.id) ?? 0) + 1 / (k + i + 1)));
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

// Maximal Marginal Relevance over an already-ranked list. Relevance is the list's own score (e.g. the RRF score, so
// both BM25 and vectors count), min-max scaled to 0..1; redundancy is the highest cosine to a passage already picked.
export function mmr(candidates: Scored[], vectors: Map<string, ArrayLike<number>>, k = 6, lambda = 0.7): string[] {
  const pool = candidates.filter((c) => vectors.has(c.id));
  if (!pool.length) return [];
  const hi = Math.max(...pool.map((c) => c.score));
  const lo = Math.min(...pool.map((c) => c.score));
  const rel = (c: Scored) => (hi === lo ? 1 : (c.score - lo) / (hi - lo));
  const picked: string[] = [];
  while (picked.length < k && pool.length) {
    let best = 0;
    let bestScore = -Infinity;
    pool.forEach((c, i) => {
      const v = vectors.get(c.id)!;
      const redundancy = picked.length ? Math.max(...picked.map((p) => dot(v, vectors.get(p)!))) : 0;
      const score = lambda * rel(c) - (1 - lambda) * redundancy;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    picked.push(pool.splice(best, 1)[0].id);
  }
  return picked;
}
