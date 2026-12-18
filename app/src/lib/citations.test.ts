import { describe, expect, it } from 'vitest';
import { linkCitations, parseCitations } from './citations';

describe('parseCitations', () => {
  it('finds single, adjacent and comma-separated citations in order, without duplicates', () => {
    expect(parseCitations('Wax melts [2]. The cup forms [1][3]. Again [2, 4].')).toEqual([2, 1, 3, 4]);
  });
  it('drops numbers outside 1..max', () => {
    expect(parseCitations('See [0] and [7] and [3].', 6)).toEqual([3]);
  });
  it('ignores Markdown links and non-numeric brackets', () => {
    expect(parseCitations('[a link](http://x) and [note] and [1a]')).toEqual([]);
  });
});

describe('linkCitations', () => {
  it('turns citations into #cite links', () => {
    expect(linkCitations('Yes [1][2].', 3)).toBe('Yes [\\[1\\]](#cite-1)[\\[2\\]](#cite-2).');
    expect(linkCitations('Both [1, 3].', 3)).toBe('Both [\\[1\\]](#cite-1)[\\[3\\]](#cite-3).');
  });
  it('leaves out-of-range citations as plain text', () => {
    expect(linkCitations('Made up [9].', 6)).toBe('Made up [9].');
  });
});
