import { describe, expect, it } from 'vitest';
import { highlightTerms, escapeRegExp } from './highlight';
import { approxTokens, stem, tokenize } from './text';

describe('text', () => {
  it('lowercases, strips accents and stopwords, and stems', () => {
    expect(tokenize('The Reactions of Café chemistry, and the flames!')).toEqual(['reaction', 'cafe', 'chemistry', 'flam']);
  });
  it('keeps numbers, drops single letters', () => {
    expect(tokenize('a 3 b CO2')).toEqual(['3', 'co2']);
  });
  it('stems plurals and verb forms to a shared root', () => {
    expect(stem('produces')).toBe(stem('produced'));
    expect(stem('bodies')).toBe('body');
    expect(stem('gas')).toBe('gas');
  });
  it('estimates tokens at 4 characters each', () => {
    expect(approxTokens('x'.repeat(2000))).toBe(500);
  });
  it('picks question terms to highlight', () => {
    expect(highlightTerms('Why does the candle flame stay cup-shaped?')).toEqual(['candle', 'flame', 'stay', 'cup', 'shap']);
    expect(escapeRegExp('a.b*c')).toBe('a\\.b\\*c');
  });
});
