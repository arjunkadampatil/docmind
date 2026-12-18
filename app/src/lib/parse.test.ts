import { describe, expect, it } from 'vitest';
import { fileKind, pdfItemsToText, readFile, titleFromFile } from './parse';

const at = (str: string, y: number, hasEOL = false) => ({ str, transform: [1, 0, 0, 1, 0, y], hasEOL });

describe('pdfItemsToText', () => {
  it('rebuilds lines from baselines and joins wrapped paragraph lines', () => {
    const text = pdfItemsToText([at('The flame', 700), at('is bright', 700), at('and steady.', 688), at('New paragraph', 660), at('Here.', 660, true)]);
    expect(text).toBe('The flame is bright and steady.\nNew paragraph Here.');
  });
  it('re-joins words hyphenated across lines', () => {
    expect(pdfItemsToText([at('capil-', 700), at('lary attraction', 688)])).toBe('capillary attraction');
  });
  it('keeps a line break after a sentence end', () => {
    expect(pdfItemsToText([at('First.', 700), at('Second', 688)])).toBe('First.\nSecond');
  });
});

describe('files', () => {
  it('detects kinds by type and extension', () => {
    expect(fileKind({ name: 'a.PDF', type: '' })).toBe('pdf');
    expect(fileKind({ name: 'x', type: 'application/pdf' })).toBe('pdf');
    expect(fileKind({ name: 'b.docx', type: '' })).toBe('docx');
    expect(fileKind({ name: 'c.markdown', type: '' })).toBe('md');
    expect(fileKind({ name: 'd.txt', type: '' })).toBe('txt');
    expect(fileKind({ name: 'e.csv', type: 'text/csv' })).toBe('txt');
    expect(fileKind({ name: 'f.png', type: 'image/png' })).toBeNull();
  });
  it('makes readable titles', () => {
    expect(titleFromFile('my_notes-final.md')).toBe('my notes final');
    expect(titleFromFile('.pdf')).toBe('.pdf');
  });
  it('reads text and Markdown files locally', async () => {
    const r = await readFile(new File(['# Hi\n\nThere'], 'notes.md', { type: 'text/markdown' }));
    expect(r).toEqual({ kind: 'md', pages: [{ page: null, text: '# Hi\n\nThere' }] });
  });
  it('rejects unsupported, empty and oversized files', async () => {
    await expect(readFile(new File(['x'], 'a.png', { type: 'image/png' }))).rejects.toThrow('Unsupported file type');
    await expect(readFile(new File(['   '], 'a.txt'))).rejects.toThrow('The file is empty.');
    const big = new File(['x'], 'big.txt');
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 });
    await expect(readFile(big)).rejects.toThrow('larger than 15 MB');
  });
});
