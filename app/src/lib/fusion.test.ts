import { describe, expect, it } from 'vitest';
import { dot, mmr, rrf, vectorSearch } from './fusion';

const unit = (...v: number[]) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};

describe('vectorSearch', () => {
  it('ranks by cosine (dot product of unit vectors)', () => {
    const items = [
      { id: 'x', vector: unit(1, 0) },
      { id: 'y', vector: unit(1, 1) },
      { id: 'z', vector: unit(0, 1) },
    ];
    const r = vectorSearch(unit(1, 0.2), items, 2);
    expect(r.map((s) => s.id)).toEqual(['x', 'y']);
    expect(r[0].score).toBeCloseTo(dot(unit(1, 0.2), unit(1, 0)));
  });
});

describe('rrf', () => {
  it('sums 1/(k+rank) across lists', () => {
    const fused = rrf([
      [{ id: 'a', score: 9 }, { id: 'b', score: 5 }],
      [{ id: 'b', score: 0.9 }, { id: 'c', score: 0.8 }],
    ]);
    expect(fused.map((s) => s.id)).toEqual(['b', 'a', 'c']);
    expect(fused[0].score).toBeCloseTo(1 / 62 + 1 / 61);
    expect(fused[1].score).toBeCloseTo(1 / 61);
  });
  it('ignores the raw scores, only ranks matter', () => {
    const a = rrf([[{ id: 'p', score: 1000 }], [{ id: 'q', score: 0.001 }]]);
    expect(a[0].score).toBeCloseTo(a[1].score);
  });
});

describe('mmr', () => {
  const vectors = new Map([
    ['a', unit(1, 0, 0)],
    ['a2', unit(1, 0.05, 0)],
    ['b', unit(0, 1, 0)],
    ['c', unit(0, 0, 1)],
  ]);
  const ranked = [
    { id: 'a', score: 4 },
    { id: 'a2', score: 3.9 },
    { id: 'b', score: 3 },
    { id: 'c', score: 1 },
  ];
  it('keeps the top item first and skips near-duplicates', () => {
    expect(mmr(ranked, vectors, 2)).toEqual(['a', 'b']);
  });
  it('with lambda = 1 it keeps the original order', () => {
    expect(mmr(ranked, vectors, 4, 1)).toEqual(['a', 'a2', 'b', 'c']);
  });
  it('handles equal scores, unknown ids and an empty list', () => {
    expect(mmr([{ id: 'a', score: 1 }, { id: 'b', score: 1 }, { id: 'nope', score: 5 }], vectors, 3)).toEqual(['a', 'b']);
    expect(mmr([], vectors)).toEqual([]);
  });
});
