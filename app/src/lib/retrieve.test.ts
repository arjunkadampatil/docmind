import { describe, expect, it } from 'vitest';
import { SearchIndex } from './retrieve';

// Tiny 3-d "embeddings": axis 0 = candles, axis 1 = plants, axis 2 = software.
const chunks = [
  { id: 'c1', docId: 'candle', text: 'The candle flame melts the wax into a cup.', vector: [1, 0, 0] },
  { id: 'c2', docId: 'candle', text: 'Capillary attraction carries fuel up the wick.', vector: [0.9, 0.1, 0] },
  { id: 'p1', docId: 'plants', text: 'Chloroplasts capture light energy.', vector: [0, 1, 0] },
  { id: 'p2', docId: 'plants', text: 'The Calvin cycle fixes carbon dioxide using RuBisCO.', vector: [0.1, 0.9, 0] },
  { id: 'r1', docId: 'readme', text: 'DocMind stores vectors in IndexedDB.', vector: [0, 0, 1] },
].map((c) => {
  const n = Math.hypot(...c.vector);
  return { ...c, vector: c.vector.map((x) => x / n) };
});

describe('SearchIndex', () => {
  const index = new SearchIndex(chunks);

  it('BM25 mode uses keywords only', () => {
    expect(index.search('Calvin cycle RuBisCO', [1, 0, 0], { mode: 'bm25' })[0]).toBe('p2');
  });
  it('vector mode uses meaning only', () => {
    expect(index.search('zzz', [0, 0, 1], { mode: 'vector', k: 1 })).toEqual(['r1']);
  });
  it('hybrid fuses both, so a chunk strong in both wins', () => {
    const r = index.search('wick fuel', [0.9, 0.1, 0], { mode: 'hybrid' });
    expect(r[0]).toBe('c2');
    expect(r).toContain('c1');
  });
  it('falls back to BM25 when there is no query vector', () => {
    expect(index.search('chloroplasts', null, { mode: 'hybrid' })).toEqual(['p1']);
  });
  it('limits results to k and can scope to documents', () => {
    expect(index.search('the', [1, 1, 1], { mode: 'vector', k: 2 })).toHaveLength(2);
    const scoped = index.search('candle light', [0.5, 0.5, 0], { docIds: ['plants'] });
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((id) => index.chunk(id)!.docId === 'plants')).toBe(true);
  });
  it('MMR keeps the best chunk first and returns k chunks', () => {
    const r = index.search('candle', [1, 0, 0], { mode: 'vector', useMmr: true, k: 3 });
    expect(r[0]).toBe('c1');
    expect(new Set(r).size).toBe(3);
  });
});
