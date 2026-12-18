import { describe, expect, it } from 'vitest';
import { BM25 } from './bm25';

const docs = [
  { id: 'a', text: 'The candle flame is bright at the top.' },
  { id: 'b', text: 'Chlorophyll absorbs red and blue light; plants look green.' },
  { id: 'c', text: 'Capillary attraction lifts melted wax up the candle wick to the flame.' },
  { id: 'd', text: 'Weather report: rain tomorrow.' },
];

describe('BM25', () => {
  const bm = new BM25(docs);
  it('ranks documents that share query terms', () => {
    const r = bm.search('how does wax reach the candle flame');
    expect(r[0].id).toBe('c');
    expect(r.map((s) => s.id)).toContain('a');
    expect(r.map((s) => s.id)).not.toContain('d');
  });
  it('matches stemmed forms', () => {
    expect(bm.search('absorbing plant')[0].id).toBe('b');
  });
  it('gives rare terms a higher idf than common ones', () => {
    expect(bm.idf('chlorophyll')).toBeGreaterThan(bm.idf('candle'));
    expect(bm.idf('never-seen')).toBeGreaterThan(bm.idf('chlorophyll'));
  });
  it('returns nothing for stopword-only or unknown queries, and respects k', () => {
    expect(bm.search('the of and')).toEqual([]);
    expect(bm.search('zebra')).toEqual([]);
    expect(bm.search('candle flame', 1)).toHaveLength(1);
  });
  it('normalises for document length', () => {
    const long = new BM25([
      { id: 'short', text: 'photosynthesis' },
      { id: 'long', text: `photosynthesis ${'filler words here '.repeat(30)}` },
    ]);
    expect(long.search('photosynthesis')[0].id).toBe('short');
  });
});
