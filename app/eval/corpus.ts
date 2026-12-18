// Builds the sample corpus in Node exactly as the browser does: same parser rules, chunker, embedding model and index.
import { env, pipeline } from '@huggingface/transformers';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { SAMPLES } from '../src/data/samples';
import type { PageText } from '../src/lib/chunk';
import { buildDocument } from '../src/lib/ingest';
import { pdfItemsToText, type PdfTextItem } from '../src/lib/parse';
import { SearchIndex } from '../src/lib/retrieve';
import type { ChunkRecord, DocRecord } from '../src/lib/store';

env.localModelPath = fileURLToPath(new URL('../public/models/', import.meta.url));
env.allowRemoteModels = false;
const fe = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });

export async function embed(texts: string[]): Promise<number[][]> {
  return (await fe(texts, { pooling: 'mean', normalize: true })).tolist() as number[][];
}

async function pdfPages(path: URL): Promise<PageText[]> {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(path)) }).promise;
  const pages: PageText[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push({ page: i, text: pdfItemsToText(content.items as PdfTextItem[]).replace(/\n\s*\d{1,4}\s*$/, '') });
  }
  return pages;
}

export async function loadCorpus() {
  const docs: DocRecord[] = [];
  const chunks: ChunkRecord[] = [];
  for (const s of SAMPLES) {
    const path = new URL(`../public${s.file}`, import.meta.url);
    const pages = s.kind === 'pdf' ? await pdfPages(path) : [{ page: null, text: readFileSync(path, 'utf8') }];
    const built = await buildDocument({ id: s.id, title: s.title, kind: s.kind, pages, sample: true }, embed);
    docs.push(built.doc);
    chunks.push(...built.chunks);
  }
  return { docs, chunks, index: new SearchIndex(chunks) };
}

export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
