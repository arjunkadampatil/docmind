import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DocKind } from './parse';

export interface DocRecord {
  id: string;
  title: string;
  kind: DocKind;
  source?: string;
  sample?: boolean;
  pages: number | null;
  chunkCount: number;
  chars: number;
  addedAt: number;
}

export interface ChunkRecord {
  id: string;
  docId: string;
  index: number;
  text: string;
  page: number | null;
  pageEnd: number | null;
  heading: string | null;
  vector: Float32Array;
}

interface Schema extends DBSchema {
  docs: { key: string; value: DocRecord };
  chunks: { key: string; value: ChunkRecord; indexes: { byDoc: string } };
}

let db: Promise<IDBPDatabase<Schema>> | null = null;
const open = () =>
  (db ??= openDB<Schema>('docmind', 1, {
    upgrade(d) {
      d.createObjectStore('docs', { keyPath: 'id' });
      d.createObjectStore('chunks', { keyPath: 'id' }).createIndex('byDoc', 'docId');
    },
  }));

export async function saveDoc(doc: DocRecord, chunks: ChunkRecord[]): Promise<void> {
  const tx = (await open()).transaction(['docs', 'chunks'], 'readwrite');
  await Promise.all([tx.objectStore('docs').put(doc), ...chunks.map((c) => tx.objectStore('chunks').put(c)), tx.done]);
}

export async function listDocs(): Promise<DocRecord[]> {
  return (await (await open()).getAll('docs')).sort((a, b) => a.addedAt - b.addedAt);
}

export async function allChunks(): Promise<ChunkRecord[]> {
  return (await open()).getAll('chunks');
}

export async function deleteDoc(id: string): Promise<void> {
  const d = await open();
  const keys = await d.getAllKeysFromIndex('chunks', 'byDoc', id);
  const tx = d.transaction(['docs', 'chunks'], 'readwrite');
  await Promise.all([tx.objectStore('docs').delete(id), ...keys.map((k) => tx.objectStore('chunks').delete(k)), tx.done]);
}

export async function clearAll(): Promise<void> {
  const tx = (await open()).transaction(['docs', 'chunks'], 'readwrite');
  await Promise.all([tx.objectStore('docs').clear(), tx.objectStore('chunks').clear(), tx.done]);
}
