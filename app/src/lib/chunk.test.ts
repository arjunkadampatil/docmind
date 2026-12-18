import { describe, expect, it } from 'vitest';
import { chunkPages } from './chunk';

const sentence = (i: number) => `Sentence number ${i} talks about candles and flames in some detail.`;
const para = (from: number, n: number) => Array.from({ length: n }, (_, i) => sentence(from + i)).join(' ');

describe('chunkPages', () => {
  it('keeps a short document in one chunk', () => {
    const chunks = chunkPages([{ page: null, text: 'Hello world.\n\nSecond paragraph.' }]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({ index: 0, text: 'Hello world.\n\nSecond paragraph.', page: null, heading: null });
  });

  it('splits long text into chunks no larger than the limit, with overlap', () => {
    const text = Array.from({ length: 30 }, (_, p) => para(p * 10, 10)).join('\n\n');
    const chunks = chunkPages([{ page: null, text }], 100, 20);
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(400);
    // Consecutive chunks share text (the overlap).
    for (let i = 1; i < chunks.length; i++) {
      const tail = chunks[i - 1].text.slice(-60);
      expect(chunks[i].text.includes(tail.slice(tail.indexOf(' ') + 1, tail.indexOf(' ') + 30)) || chunks[i].text.startsWith('Sentence')).toBe(true);
    }
    // Every sentence survives chunking.
    const all = chunks.map((c) => c.text).join(' ');
    for (let i = 0; i < 300; i += 37) expect(all).toContain(sentence(i));
  });

  it('carries roughly the requested overlap between neighbours', () => {
    const text = Array.from({ length: 40 }, (_, i) => sentence(i)).join('\n');
    const [a, b] = chunkPages([{ page: null, text }], 100, 30);
    const shared = b.text.split('\n').filter((line) => a.text.includes(line));
    expect(shared.length).toBeGreaterThanOrEqual(1);
    expect(shared.join('\n').length).toBeLessThanOrEqual(120);
  });

  it('maps chunks to page ranges', () => {
    const pages = [1, 2, 3].map((page) => ({ page, text: para(page * 100, 8) }));
    const chunks = chunkPages(pages, 150, 20);
    expect(chunks[0].page).toBe(1);
    expect(chunks.at(-1)!.pageEnd).toBe(3);
    for (const c of chunks) {
      expect(c.page).not.toBeNull();
      expect(c.pageEnd!).toBeGreaterThanOrEqual(c.page!);
      // The first sentence of a chunk belongs to the chunk's first page.
      expect(Math.floor(Number(c.text.match(/Sentence number (\d+)/)![1]) / 100)).toBe(c.page);
    }
    const onPage2 = chunks.find((c) => c.text.includes(sentence(203)))!;
    expect([onPage2.page, onPage2.pageEnd]).toContain(2);
  });

  it('records the nearest Markdown heading', () => {
    const md = `# Guide\n\nIntro text.\n\n## Install\n\n${para(0, 12)}\n\n## Usage\n\n${para(50, 12)}`;
    const chunks = chunkPages([{ page: null, text: md }], 120, 10);
    const usage = chunks.find((c) => c.text.includes(sentence(55)))!;
    expect(usage.heading).toBe('Usage');
    expect(chunks[0].heading).toBe('Guide');
  });

  it('hard-splits a single huge word', () => {
    const chunks = chunkPages([{ page: null, text: 'x'.repeat(1000) }], 100, 0);
    expect(chunks.map((c) => c.text.length)).toEqual([400, 400, 200]);
  });

  it('skips empty pages and normalises whitespace', () => {
    const chunks = chunkPages([{ page: 1, text: '   ' }, { page: 2, text: 'a\r\n\r\n\r\n\r\nb   c' }]);
    expect(chunks).toEqual([{ index: 0, text: 'a\n\nb c', page: 2, pageEnd: 2, heading: null }]);
  });
});
