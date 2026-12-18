// Builds the three preloaded sample documents in public/samples from open sources:
//  1. Michael Faraday, "The Chemical History of a Candle", Lecture I (1861, public domain) -> a paginated PDF
//  2. Wikipedia, "Photosynthesis" (CC BY-SA 4.0) -> Markdown with attribution
//  3. This project's README -> Markdown
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = new URL('./.src/', import.meta.url);
const OUT = new URL('../public/samples/', import.meta.url);
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const WIKI_TITLE = 'Photosynthesis';
const WIKI_API = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts|revisions&rvprop=ids|timestamp&explaintext=1&titles=${WIKI_TITLE}&format=json&formatversion=2`;
const CANDLE_URL = 'https://www.gutenberg.org/cache/epub/14474/pg14474.txt';

async function cached(name: string, url: string): Promise<string> {
  const file = new URL(name, SRC);
  if (!existsSync(file)) {
    const res = await fetch(url, { headers: { 'user-agent': 'docmind-sample-builder/1.0' } });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return readFileSync(file, 'utf8');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function candlePdf() {
  const raw = (await cached('candle.txt', CANDLE_URL)).replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const start = lines.findIndex((l, i) => i > 140 && l.trim() === 'LECTURE I.');
  const end = lines.findIndex((l, i) => i > start && l.trim() === 'LECTURE II.');
  const body = lines.slice(start + 1, end).join('\n');
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p && !/^\[Illustration/.test(p));
  const [subtitle, ...rest] = paragraphs;
  const html = `<!doctype html><html><head><style>
    body{font-family:Georgia,serif;font-size:11.5pt;line-height:1.5;color:#111;margin:0}
    h1{font-size:20pt;margin:0 0 2px} h2{font-size:12pt;font-weight:normal;font-style:italic;margin:0 0 14px}
    p{margin:0 0 9px;text-align:justify} .src{font-size:9pt;color:#444;border-top:1px solid #999;padding-top:6px;margin-top:18px}
  </style></head><body>
    <h1>The Chemical History of a Candle: Lecture I</h1>
    <h2>Michael Faraday, 1861. ${esc(subtitle)}</h2>
    ${rest.map((p) => `<p>${esc(p)}</p>`).join('\n')}
    <p class="src">Public-domain text (first published 1861), from the Project Gutenberg transcription, eBook #14474. Typeset for the DocMind demo.</p>
  </body></html>`;
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.setContent(html);
  const pdf = await page.pdf({
    format: 'A4',
    margin: { top: '18mm', bottom: '20mm', left: '20mm', right: '20mm' },
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8pt;width:100%;text-align:center;color:#666"><span class="pageNumber"></span></div>',
  });
  await browser.close();
  writeFileSync(new URL('faraday-candle-lecture-1.pdf', OUT), pdf);
}

async function wikipedia() {
  const page = JSON.parse(await cached('photo.json', WIKI_API)).query.pages[0];
  const text = (page.extract as string)
    .split(/\n== (See also|Notes|References|Further reading|External links) ==/)[0]
    .replace(/^==== (.+) ====$/gm, '#### $1')
    .replace(/^=== (.+) ===$/gm, '### $1')
    .replace(/^== (.+) ==$/gm, '## $1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const rev = page.revisions[0];
  const md = `# ${page.title}

> From Wikipedia, the free encyclopedia: [${page.title}](https://en.wikipedia.org/w/index.php?title=${page.title}&oldid=${rev.revid}) (revision ${rev.revid}, ${rev.timestamp.slice(0, 10)}).
> Text is available under the [Creative Commons Attribution-ShareAlike 4.0 License](https://creativecommons.org/licenses/by-sa/4.0/); the authors are listed in the [page history](https://en.wikipedia.org/w/index.php?title=${page.title}&action=history).
> Changes: plain-text export; images, tables, notes and references removed.

${text}
`;
  writeFileSync(new URL('photosynthesis-wikipedia.md', OUT), md);
}

await candlePdf();
await wikipedia();
// The evaluation table is left out: the README is itself an evaluation document, so its score must not depend on it.
const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8').replace(
  /<!-- eval:start -->[\s\S]*?<!-- eval:end -->/,
  'The results table is in the README on GitHub.',
);
writeFileSync(new URL('docmind-readme.md', OUT), readme);
console.log('samples written to public/samples');
