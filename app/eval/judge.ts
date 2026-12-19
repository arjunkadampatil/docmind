// Answer faithfulness with an LLM judge. Generates each answer exactly as /api/chat does (same prompt, same top-6
// hybrid + MMR passages, same model fallback), then asks Gemini to grade it. Run once; the output is committed as judge-results.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { askGemini, buildUserMessage, callGemini, geminiText, MODELS, NOT_FOUND, SYSTEM_PROMPT, TIMEOUTS, type Context } from '../api/chat';
import { parseCitations } from '../src/lib/citations';
import { embed, loadCorpus } from './corpus';
import { QA_PAIRS, UNANSWERABLE } from './qa';

const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error('Set GEMINI_API_KEY to run the judge.');
const judgeUrl = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const GRADE_TIMEOUT_MS = 150_000; // offline, so the slower main model gets plenty of time to grade
const PAUSE_MS = 7000; // stay under the free tier's requests-per-minute limit
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Network errors (not HTTP errors) are retried a few times; progress is saved after every question so a run can resume.
async function retrying<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tries || /^Gemini \d+/.test((e as Error).message)) throw e;
      console.log(`  network error (${(e as Error).message}), retrying`);
      await sleep(10_000 * i);
    }
  }
}
const PROGRESS = new URL('./.cache/judge-progress.json', import.meta.url);
mkdirSync(new URL('./.cache/', import.meta.url), { recursive: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const saved: { results: any[]; unanswerable: any[] } = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, 'utf8')) : { results: [], unanswerable: [] };
const save = () => writeFileSync(PROGRESS, JSON.stringify(saved));

const { docs, chunks, index } = await loadCorpus();
const titles = new Map(docs.map((d) => [d.id, d.title]));
const byId = new Map(chunks.map((c) => [c.id, c]));

async function retrieve(question: string): Promise<Context[]> {
  const [vector] = await embed([question]);
  return index.search(question, vector, { mode: 'hybrid', useMmr: true }).map((id) => {
    const c = byId.get(id)!;
    return { title: titles.get(c.docId)!, page: c.page, text: c.text };
  });
}

async function answer(question: string, contexts: Context[]): Promise<{ text: string; model: string }> {
  const prompt = { systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents: [{ role: 'user' as const, parts: [{ text: buildUserMessage('qa', question, contexts) }] }] };
  const { res, model } = await askGemini(key!, prompt, 'qa', AbortSignal.timeout(TIMEOUTS.upstreamMs));
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  let text = '';
  for await (const t of geminiText(res)) text += t;
  return { text: text.trim(), model };
}

const JUDGE_PROMPT = `You grade answers produced by a retrieval-augmented assistant. You get numbered context passages, a question,
a reference answer written by a person, and the assistant's answer. Reply with JSON only:
{"faithful": boolean, "correct": boolean, "reason": string}
- faithful: true only if every factual claim in the answer is supported by the context passages (ignore citation formatting).
- correct: true if the answer gives the same key facts as the reference answer (wording may differ; extra supported detail is fine).
- reason: one short sentence.`;

// Grades with the main model (thinking allowed); Flash-Lite only if the main model fails or times out.
async function judge(question: string, reference: string, contexts: Context[], reply: string) {
  const passages = contexts.map((c, i) => `[${i + 1}] ${c.text}`).join('\n\n');
  const body = {
    systemInstruction: { parts: [{ text: JUDGE_PROMPT }] },
    contents: [{ role: 'user' as const, parts: [{ text: `Context passages:\n${passages}\n\nQuestion: ${question}\nReference answer: ${reference}\nAssistant answer: ${reply}` }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 8192 },
  };
  for (const model of [MODELS.primary, MODELS.fallback]) {
    try {
      const res = await callGemini(key!, body, { retries: 3, baseDelayMs: 5000, url: judgeUrl(model), signal: AbortSignal.timeout(GRADE_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text: string }) => p.text).join('');
      return { ...(JSON.parse(text) as { faithful: boolean; correct: boolean; reason: string }), grader: model };
    } catch (e) {
      if (model === MODELS.fallback) throw e;
      console.log(`  grader ${model} failed (${(e as Error).message.slice(0, 80)}), using ${MODELS.fallback}`);
    }
  }
  throw new Error('unreachable');
}

// e.g. "answers by gemini-flash-lite-latest (20) and gemini-flash-latest (8), graded by gemini-flash-latest (25)"
const count = (xs: string[]) => [...new Set(xs)].map((m) => `${m} (${xs.filter((x) => x === m).length})`).join(' and ');
const describe = (answeredBy: string[], gradedBy: string[]) => `answers by ${count(answeredBy)}, graded by ${count(gradedBy)}`;

const results = saved.results;
for (const q of QA_PAIRS) {
  if (results.some((r) => r.id === q.id)) continue;
  const contexts = await retrieve(q.question);
  const reply = await retrying(() => answer(q.question, contexts));
  await sleep(PAUSE_MS);
  const grade = await retrying(() => judge(q.question, q.answer, contexts, reply.text));
  await sleep(PAUSE_MS);
  const citations = parseCitations(reply.text, contexts.length);
  results.push({ id: q.id, question: q.question, reference: q.answer, answer: reply.text, answeredBy: reply.model, citations, ...grade });
  save();
  console.log(`#${q.id} faithful=${grade.faithful} correct=${grade.correct} citations=${citations.join(',') || '-'} answer=${reply.model} grader=${grade.grader}`);
}

const unanswerable = saved.unanswerable;
for (const question of UNANSWERABLE) {
  if (unanswerable.some((u) => u.question === question)) continue;
  const contexts = await retrieve(question);
  const reply = await retrying(() => answer(question, contexts));
  await sleep(PAUSE_MS);
  unanswerable.push({ question, answer: reply.text, answeredBy: reply.model, saidNotFound: reply.text.includes(NOT_FOUND) });
  save();
  console.log(`unanswerable: ${reply.text.includes(NOT_FOUND)} - ${question} (${reply.model})`);
}

const summary = {
  judged: results.length,
  faithful: results.filter((r) => r.faithful).length,
  correct: results.filter((r) => r.correct).length,
  cited: results.filter((r) => r.citations.length > 0).length,
  notFoundCorrect: unanswerable.filter((u) => u.saidNotFound).length,
  unanswerable: unanswerable.length,
  model: describe([...results.map((r) => r.answeredBy), ...unanswerable.map((u) => u.answeredBy)], results.map((r) => r.grader)),
  date: new Date().toISOString().slice(0, 10),
};
console.log(summary);
writeFileSync(new URL('./judge-results.json', import.meta.url), `${JSON.stringify({ summary, results, unanswerable }, null, 1)}\n`);
console.log('Now run npm run eval to update the README and the About page.');
