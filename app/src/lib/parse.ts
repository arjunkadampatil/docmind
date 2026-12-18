import type { PageText } from './chunk';

export interface PdfTextItem { str: string; hasEOL?: boolean; transform?: number[] }
export type DocKind = 'pdf' | 'docx' | 'md' | 'txt' | 'url';

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

// Rebuilds lines from pdf.js text items: a new line when pdf.js marks end-of-line or the baseline moves.
export function pdfItemsToText(items: PdfTextItem[]): string {
  let out = '';
  let lastY: number | undefined;
  for (const it of items) {
    const y = it.transform?.[5];
    if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
    if (it.str) {
      if (out && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' ';
      out += it.str;
    }
    if (it.hasEOL) out += '\n';
    if (y !== undefined) lastY = y;
  }
  // Re-join words hyphenated across lines, and lines inside a paragraph.
  return out
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/([^.!?:\n])\n(?=[a-z(])/g, '$1 ')
    .trim();
}

export function fileKind(file: { name: string; type: string }): Exclude<DocKind, 'url'> | null {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'md';
  if (name.endsWith('.txt') || file.type.startsWith('text/')) return 'txt';
  return null;
}

async function pdfPages(data: ArrayBuffer): Promise<PageText[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  const pages: PageText[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    // Drop a bare page number line (footer) so it does not end up inside chunks.
    pages.push({ page: i, text: pdfItemsToText(content.items as PdfTextItem[]).replace(/\n\s*\d{1,4}\s*$/, '') });
  }
  await task.destroy();
  return pages;
}

async function docxText(data: ArrayBuffer): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  return (await mammoth.extractRawText({ arrayBuffer: data })).value;
}

// Everything happens in the browser: the file is read locally and never uploaded.
export async function readFile(file: File): Promise<{ kind: Exclude<DocKind, 'url'>; pages: PageText[] }> {
  const kind = fileKind(file);
  if (!kind) throw new Error('Unsupported file type. Use PDF, DOCX, Markdown or plain text.');
  if (file.size > MAX_FILE_BYTES) throw new Error('File is larger than 15 MB.');
  const data = await file.arrayBuffer();
  const pages = kind === 'pdf' ? await pdfPages(data) : [{ page: null, text: kind === 'docx' ? await docxText(data) : new TextDecoder().decode(data) }];
  if (!pages.some((p) => p.text.trim())) throw new Error(kind === 'pdf' ? 'No text found. Is this a scanned PDF?' : 'The file is empty.');
  return { kind, pages };
}

export const titleFromFile = (name: string) => name.replace(/\.(pdf|docx|md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim() || name;
