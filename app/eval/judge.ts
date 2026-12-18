// Answer faithfulness with an LLM judge. Generates each answer exactly as /api/chat does (same prompt, same top-6
// hybrid + MMR passages), then asks Gemini to grade it. Run once; the output is committed as judge-results.json.
import { writeFileSync } from 'node:fs';
import { buildUserMessage, callGemini, geminiText, NOT_FOUND, SYSTEM_PROMPT, type Context } from '../api/chat';
import { parseCitations } from '../src/lib/citations';
import { embed, loadCorpus } from './corpus';
import { QA_PAIRS, UNANSWERABLE } from './qa';

const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error('Set GEMINI_API_KEY to run the judge.');
const JUDGE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';
const PAUSE_MS = 7000; // stay under the free tier's requests-per-minute limit
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

async function answer(question: string, contexts: Context[]): Promise<string> {
  const res = await callGemini(key!, {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: buildUserMessage('qa', question, contexts) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
  }, { retries: 5, baseDelayMs: 5000 });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  let text = '';
  for await (const t of geminiText(res)) text += t;
  return text.trim();
}

const JUDGE_PROMPT = `You grade answers produced by a retrieval-augmented assistant. You get numbered context passages, a question,
a reference answer written by a person, and the assistant's answer. Reply with JSON only:
{"faithful": boolean, "correct": boolean, "reason": string}
- faithful: true only if every factual claim in the answer is supported by the context passages (ignore citation formatting).
- correct: true if the answer gives the same key facts as the reference answer (wording may differ; extra supported detail is fine).
- reason: one short sentence.`;

async function judge(question: string, reference: string, contexts: Context[], reply: string) {
  const passages = contexts.map((c, i) => `[${i + 1}] ${c.text}`).join('\n\n');
  const res = await callGemini(key!, {
    systemInstruction: { parts: [{ text: JUDGE_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: `Context passages:\n${passages}\n\nQuestion: ${question}\nReference answer: ${reference}\nAssistant answer: ${reply}` }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 2048 },
  }, { retries: 5, baseDelayMs: 5000, url: JUDGE_URL });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text: string }) => p.text).join('');
  return JSON.parse(text) as { faithful: boolean; correct: boolean; reason: string };
}

const results = [];
for (const q of QA_PAIRS) {
  const contexts = await retrieve(q.question);
  const reply = await answer(q.question, contexts);
  await sleep(PAUSE_MS);
  const grade = await judge(q.question, q.answer, contexts, reply);
  await sleep(PAUSE_MS);
  const citations = parseCitations(reply, contexts.length);
  results.push({ id: q.id, question: q.question, reference: q.answer, answer: reply, citations, ...grade });
  console.log(`#${q.id} faithful=${grade.faithful} correct=${grade.correct} citations=${citations.join(',') || '-'}`);
}

const unanswerable = [];
for (const question of UNANSWERABLE) {
  const reply = await answer(question, await retrieve(question));
  await sleep(PAUSE_MS);
  unanswerable.push({ question, answer: reply, saidNotFound: reply.includes(NOT_FOUND) });
  console.log(`unanswerable: ${reply.includes(NOT_FOUND)} - ${question}`);
}

const summary = {
  judged: results.length,
  faithful: results.filter((r) => r.faithful).length,
  correct: results.filter((r) => r.correct).length,
  cited: results.filter((r) => r.citations.length > 0).length,
  notFoundCorrect: unanswerable.filter((u) => u.saidNotFound).length,
  unanswerable: unanswerable.length,
  model: 'gemini-flash-latest',
  date: new Date().toISOString().slice(0, 10),
};
console.log(summary);
writeFileSync(new URL('./judge-results.json', import.meta.url), `${JSON.stringify({ summary, results, unanswerable }, null, 1)}\n`);
console.log('Now run npm run eval to update the README and the About page.');
