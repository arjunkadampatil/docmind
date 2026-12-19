import { Link } from 'react-router';
import evalData from '../data/eval.json';
import { SAMPLES } from '../data/samples';
import { CHUNK_TOKENS, OVERLAP_TOKENS } from '../lib/chunk';
import { TOP_K } from '../lib/retrieve';

interface Row { method: string; hitRate: number; mrr: number }
interface EvalSummary { pending?: boolean; questions?: number; rows?: Row[]; faithfulness?: { faithful: number; judged: number; correct: number; notFoundCorrect?: number; model?: string } }
const e = evalData as EvalSummary;
const pct = (x: number) => `${Math.round(x * 100)}%`;

const STEPS = [
  ['Parse', 'PDF pages with pdf.js, Word files with mammoth, Markdown/text as-is, or a web page fetched by a small server function (public addresses only).'],
  ['Chunk', `Recursive splitting on paragraphs, lines, sentences and words into ~${CHUNK_TOKENS}-token chunks with ${OVERLAP_TOKENS} tokens of overlap, keeping page numbers and section headings.`],
  ['Embed', 'all-MiniLM-L6-v2 (quantized ONNX, 23 MB) runs in a Web Worker with WebAssembly. Vectors and chunks are saved in IndexedDB on your device.'],
  ['Retrieve', `BM25 keyword search and vector cosine search each return their top 20; Reciprocal Rank Fusion merges them, and MMR picks the ${TOP_K} most relevant but non-redundant passages.`],
  ['Answer', `Only those ${TOP_K} passages (and your last few turns) go to Gemini, which must answer from them alone with inline citations, or say it could not find the answer. The answer streams back.`],
];

export default function About() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">How DocMind works</h1>
      <p className="mt-2 muted">Retrieval-augmented generation where everything except the final answer step runs in your browser.</p>

      <ol className="mt-6 space-y-3">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="card flex gap-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary dark:bg-indigo-500/15 dark:text-indigo-300">{i + 1}</span>
            <div>
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1 text-sm muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="card mt-6" aria-labelledby="privacy-h">
        <h2 id="privacy-h" className="text-lg font-semibold">
          What leaves your device
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>Files are read and indexed locally. Nothing is uploaded when you add a document.</li>
          <li>When you ask a question, the question, up to {TOP_K} retrieved passages and your last few chat turns are sent to the chat function and on to Gemini. Summaries and quizzes send up to 10 passages of one document.</li>
          <li>The server never logs or stores document text. Delete a document from the sidebar to remove it from your browser.</li>
        </ul>
      </section>

      <section className="card mt-6" aria-labelledby="eval-h">
        <h2 id="eval-h" className="text-lg font-semibold">
          Evaluation
        </h2>
        {e.pending || !e.rows ? (
          <p className="mt-2 text-sm muted">Run npm run eval to fill this in.</p>
        ) : (
          <>
            <p className="mt-2 text-sm">
              {e.questions} question/answer pairs written for this project over the three sample documents. A hit means a retrieved passage contains the answer.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase muted">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-semibold">Retrieval</th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">Hit rate @{TOP_K}</th>
                    <th scope="col" className="py-2 text-right font-semibold">MRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {e.rows.map((r) => (
                    <tr key={r.method}>
                      <td className="py-2 pr-4 font-medium">{r.method}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{pct(r.hitRate)}</td>
                      <td className="py-2 text-right tabular-nums">{r.mrr.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {e.faithfulness && (
              <p className="mt-3 text-sm">
                Answer faithfulness (LLM judge): <strong>{e.faithfulness.faithful}/{e.faithfulness.judged}</strong> answers fully supported by their cited passages;{' '}
                {e.faithfulness.correct}/{e.faithfulness.judged} matched the reference answer.
                {e.faithfulness.model && <> Judged once with Gemini ({e.faithfulness.model}); the model mostly grades its own answers, so this is a sanity check, not an independent measure.</>}
              </p>
            )}
          </>
        )}
      </section>

      <section className="card mt-6" aria-labelledby="samples-h">
        <h2 id="samples-h" className="text-lg font-semibold">
          Sample documents
        </h2>
        <ul className="mt-2 space-y-1 text-sm">
          {SAMPLES.map((s) => (
            <li key={s.id}>
              <a className="font-medium text-primary underline-offset-2 hover:underline dark:text-indigo-300" href={s.link}>
                {s.title}
              </a>{' '}
              <span className="muted">
                · {s.credit} · {s.licence}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm muted">
          Built by Arjun Kadam. <Link className="text-primary underline dark:text-indigo-300" to="/">Back to the chat</Link>.
        </p>
      </section>
    </div>
  );
}
