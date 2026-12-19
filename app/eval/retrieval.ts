// Retrieval evaluation: hit rate @6 and MRR for BM25-only, vector-only, hybrid (RRF) and hybrid + MMR.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { TOP_K, type Mode } from '../src/lib/retrieve';
import { embed, loadCorpus, norm } from './corpus';
import { QA_PAIRS } from './qa';

const { docs, chunks, index } = await loadCorpus();
const METHODS: Array<{ method: string; mode: Mode; useMmr: boolean }> = [
  { method: 'BM25 only', mode: 'bm25', useMmr: false },
  { method: 'Vector only', mode: 'vector', useMmr: false },
  { method: 'Hybrid (RRF)', mode: 'hybrid', useMmr: false },
  { method: 'Hybrid + MMR (app default)', mode: 'hybrid', useMmr: true },
];

const vectors = await embed(QA_PAIRS.map((q) => q.question));
const perQuestion = QA_PAIRS.map((q, i) => {
  const ranks: Record<string, number | null> = {};
  for (const m of METHODS) {
    const ids = index.search(q.question, vectors[i], { mode: m.mode, useMmr: m.useMmr, k: TOP_K });
    const at = ids.findIndex((id) => norm(index.chunk(id)!.text).includes(norm(q.evidence)));
    ranks[m.method] = at === -1 ? null : at + 1;
  }
  return { id: q.id, question: q.question, ranks };
});

// Every evidence phrase must exist in the corpus, otherwise a miss would be meaningless.
for (const q of QA_PAIRS) {
  if (!chunks.some((c) => norm(c.text).includes(norm(q.evidence)))) throw new Error(`Evidence not found in any chunk: #${q.id} "${q.evidence}"`);
}

const rows = METHODS.map(({ method }) => {
  const r = perQuestion.map((p) => p.ranks[method]);
  const hits = r.filter((x) => x !== null).length;
  const mrr = r.reduce<number>((s, x) => s + (x ? 1 / x : 0), 0) / r.length;
  return { method, hits, hitRate: +(hits / r.length).toFixed(4), mrr: +mrr.toFixed(4) };
});

console.table(rows);
console.log(`${docs.length} documents, ${chunks.length} chunks (${docs.map((d) => `${d.title}: ${d.chunkCount}`).join('; ')})`);
for (const p of perQuestion) if (Object.values(p.ranks).some((x) => x === null)) console.log(`miss #${p.id}:`, p.ranks);

const results = { questions: QA_PAIRS.length, topK: TOP_K, chunks: chunks.length, chunksPerDoc: Object.fromEntries(docs.map((d) => [d.id, d.chunkCount])), rows, perQuestion };
writeFileSync(new URL('./results.json', import.meta.url), `${JSON.stringify(results, null, 1)}\n`);

// The About page reads this summary; faithfulness comes from the committed judge run.
const summaryUrl = new URL('../src/data/eval.json', import.meta.url);
const judgeUrl = new URL('./judge-results.json', import.meta.url);
const faithfulness = existsSync(judgeUrl) ? JSON.parse(readFileSync(judgeUrl, 'utf8')).summary : undefined;
writeFileSync(summaryUrl, `${JSON.stringify({ questions: QA_PAIRS.length, rows: rows.map(({ method, hitRate, mrr }) => ({ method, hitRate, mrr })), faithfulness }, null, 1)}\n`);

// README table between the eval markers.
type Judge = { judged: number; faithful: number; correct: number; cited: number; notFoundCorrect: number; unanswerable: number; model: string; date: string };
const j = faithfulness as Judge | undefined;
const misses = perQuestion
  .filter((p) => Object.values(p.ranks).includes(null))
  .map((p) => `#${p.id} ("${p.question}") is missed by ${Object.entries(p.ranks).filter(([, v]) => v === null).map(([m]) => m).join(', ')}`)
  .join('; ');
// "answers by X (n), graded by X (m)" with one model on both sides.
const selfGraded = (model: string) => /^answers by (\S+) \(\d+\), graded by \1 \(\d+\)$/.test(model);
const table = [
  '| Retrieval method | Hit rate @6 | MRR |',
  '|---|---|---|',
  ...rows.map((r) => `| ${r.method} | ${r.hits}/${QA_PAIRS.length} (${Math.round(r.hitRate * 100)}%) | ${r.mrr.toFixed(3)} |`),
  '',
  `${chunks.length} chunks in total. Misses: ${misses || 'none'}. Hybrid retrieval ranks the right passage highest (best MRR). MMR trades a little rank for six passages that do not repeat each other, which matters more for summaries and quizzes than for single-fact questions.`,
  '',
  j
    ? `Answer quality (LLM judge run once on ${j.date}; ${j.model}): **${j.faithful}/${j.judged} answers faithful** to their passages, ${j.correct}/${j.judged} match the reference answer, ${j.cited}/${j.judged} include citations, and ${j.notFoundCorrect}/${j.unanswerable} out-of-scope questions were correctly answered with "I couldn't find that in your documents."${selfGraded(j.model) ? ' The same model wrote and graded the answers, so read this as a sanity check rather than an independent measure.' : ''}`
    : 'Answer faithfulness (LLM judge): not run yet; it needs a valid `GEMINI_API_KEY` (`npm run eval:judge`).',
].join('\n');
const readmeUrl = new URL('../../README.md', import.meta.url);
writeFileSync(readmeUrl, readFileSync(readmeUrl, 'utf8').replace(/<!-- eval:start -->[\s\S]*?<!-- eval:end -->/, () => `<!-- eval:start -->\n${table}\n<!-- eval:end -->`));
