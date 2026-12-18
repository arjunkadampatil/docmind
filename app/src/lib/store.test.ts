import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { allChunks, clearAll, deleteDoc, listDocs, saveDoc, type ChunkRecord, type DocRecord } from './store';

const doc = (id: string, addedAt: number): DocRecord => ({ id, title: id, kind: 'txt', pages: null, chunkCount: 2, chars: 10, addedAt });
const chunk = (docId: string, index: number): ChunkRecord => ({ id: `${docId}:${index}`, docId, index, text: 't', page: null, pageEnd: null, heading: null, vector: new Float32Array([1, 0]) });

describe('IndexedDB store', () => {
  it('saves, lists in order, deletes one document with its chunks, and clears', async () => {
    await saveDoc(doc('b', 2), [chunk('b', 0), chunk('b', 1)]);
    await saveDoc(doc('a', 1), [chunk('a', 0)]);
    expect((await listDocs()).map((d) => d.id)).toEqual(['a', 'b']);
    expect(await allChunks()).toHaveLength(3);
    expect((await allChunks())[0].vector.constructor.name).toBe('Float32Array');

    await deleteDoc('b');
    expect((await listDocs()).map((d) => d.id)).toEqual(['a']);
    expect((await allChunks()).map((c) => c.id)).toEqual(['a:0']);

    await clearAll();
    expect(await listDocs()).toEqual([]);
    expect(await allChunks()).toEqual([]);
  });
});
