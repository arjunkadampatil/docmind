import { describe, expect, it, vi } from 'vitest';
import { buildDocument } from './ingest';

describe('buildDocument', () => {
  it('chunks, embeds in batches with the heading prepended, and reports progress', async () => {
    const text = Array.from({ length: 60 }, (_, i) => `## Part ${i}\n\n${'Some words about the topic. '.repeat(20)}`).join('\n\n');
    const embed = vi.fn(async (texts: string[]) => texts.map(() => [0.6, 0.8]));
    const progress: number[] = [];
    const { doc, chunks } = await buildDocument({ id: 'd1', title: 'Doc', kind: 'md', pages: [{ page: null, text }] }, embed, (p) => progress.push(p));

    expect(doc).toMatchObject({ id: 'd1', title: 'Doc', kind: 'md', pages: null, chunkCount: chunks.length, chars: text.length });
    expect(chunks.length).toBeGreaterThan(8);
    expect(embed.mock.calls.every(([t]) => t.length <= 8)).toBe(true);
    expect(embed.mock.calls[0][0][0]).toMatch(/^Part 0\n## Part 0/);
    expect(chunks[1]).toMatchObject({ id: 'd1:1', docId: 'd1', index: 1 });
    expect(Array.from(chunks[0].vector)).toEqual([Math.fround(0.6), Math.fround(0.8)]);
    expect(progress.at(-1)).toBe(1);
  });

  it('counts PDF pages and rejects empty input', async () => {
    const embed = async (t: string[]) => t.map(() => [1]);
    const { doc } = await buildDocument({ title: 'P', kind: 'pdf', pages: [{ page: 1, text: 'a' }, { page: 2, text: 'b' }] }, embed);
    expect(doc.pages).toBe(2);
    expect(doc.id).toBeTruthy();
    await expect(buildDocument({ title: 'E', kind: 'txt', pages: [{ page: null, text: ' ' }] }, embed)).rejects.toThrow('No text');
  });
});
