# DocMind

[![Live demo](https://img.shields.io/badge/demo-docmind--arjunkadam.vercel.app-4F46E5?logo=vercel&logoColor=white)](https://docmind-arjunkadam.vercel.app)
[![CI](https://github.com/arjunkadampatil/docmind/actions/workflows/ci.yml/badge.svg)](https://github.com/arjunkadampatil/docmind/actions/workflows/ci.yml)
![Unit tests](https://img.shields.io/badge/unit%20tests-129%20passing-brightgreen)
![Coverage](https://img.shields.io/badge/coverage-97%25-brightgreen)
![Lighthouse](https://img.shields.io/badge/Lighthouse-90%2B-brightgreen)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Chat with your documents. Upload a PDF, Word file, Markdown or a web page and ask questions about it. Every answer cites the exact passages it came from, and your documents never leave your device.**

**Live demo:** https://docmind-arjunkadam.vercel.app (three sample documents are preloaded, so you can ask a question right away)

![Chat with a cited answer and the source passage open](docs/screenshots/chat-light.png)

## How DocMind keeps documents private

DocMind is a retrieval-augmented generation (RAG) app where the whole retrieval pipeline runs **in the browser**. Files are parsed, split into chunks, embedded and indexed on the user's device and stored in the browser's IndexedDB. Nothing is uploaded when you add a document.

When you ask a question, only the **six most relevant passages** (plus the question and the last few chat turns) are sent to the serverless function, which forwards them to Gemini to write the answer. The server never logs or stores document text, and it keeps no database. Deleting a document removes it and its vectors from IndexedDB.

This design also keeps the app on free hosting: there is no vector database and no model server. The embedding model is a 23 MB quantized ONNX file served as a static asset and run with WebAssembly in a Web Worker.

## Features

| | |
|---|---|
| **Any document** | PDF (pdf.js, keeps page numbers), DOCX (mammoth), Markdown and plain text, up to 15 MB each, or a web page imported by URL. Drag and drop several files at once. |
| **Chunking** | Recursive splitter: about 500 tokens per chunk with 80 tokens of overlap, splitting on paragraphs, then lines, sentences and words. Each chunk keeps its page range (PDF) or nearest heading (Markdown). |
| **Embeddings** | all-MiniLM-L6-v2 (384 dimensions, 8-bit quantized) through transformers.js in a Web Worker, so the page stays responsive while a document is indexed. |
| **Hybrid search** | BM25 keyword search and vector cosine similarity, merged with Reciprocal Rank Fusion (k = 60), top 6 passages. Optional MMR re-ranking (λ = 0.7) so the six passages are not near-duplicates. BM25-only and vector-only modes can be picked in the UI. |
| **Grounded answers** | Gemini answers only from the retrieved passages, with inline citations like [1][2]. If the passages do not contain the answer, it says "I couldn't find that in your documents." instead of guessing. |
| **Clickable citations** | Each citation opens the exact chunk, with the page number highlighted and the question's words marked in the text. |
| **Whole-document tools** | "Summarize" and "10 quiz questions" buttons on every document, plus "Ask only this doc" to scope a question to one file. |
| **Chat** | Answers stream in as they are written (Server-Sent Events) and render as Markdown. The last 3 question-and-answer turns are sent as memory, so follow-up questions work. Copy button on every answer. |
| **Free-tier friendly** | Answers come from `gemini-flash-latest`; if it has not started answering within 6 seconds (its free-tier latency swings from 2 s to over a minute) or is over quota, the request moves to `gemini-flash-lite-latest`, which answers in under a second. Retries on 429 and 503 with exponential backoff, a 45-second limit with a friendly message, and per-IP rate limits on both functions. |
| **Polish** | Light and dark mode, responsive down to 360 px, keyboard and screen-reader friendly, strict Content Security Policy, no third-party requests from the page. |

<table>
<tr>
<td><img src="docs/screenshots/chat-dark.png" alt="Chat in dark mode with a streamed answer"></td>
<td><img src="docs/screenshots/mobile.png" alt="DocMind on a 360 pixel wide phone screen"></td>
</tr>
</table>

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    F[PDF / DOCX / MD / TXT] --> P[Parse<br/>pdf.js, mammoth]
    U[URL] --> FU
    P --> C[Chunk<br/>~500 tokens, 80 overlap]
    C --> W[Web Worker<br/>MiniLM embeddings]
    W --> DB[(IndexedDB<br/>chunks + vectors)]
    Q[Question] --> R[Hybrid retrieval<br/>BM25 + cosine, RRF, MMR]
    DB --> R
    R -->|top 6 chunks| CH
    CH -->|SSE stream| A[Answer with citations]
  end
  subgraph Vercel functions
    FU[/api/fetch-url/] -->|readable text| P
    CH[/api/chat/] --> G[Gemini<br/>flash-latest, Flash-Lite fallback]
  end
```

1. **Parse.** PDFs are read page by page with pdf.js; lines are rebuilt from text positions, words hyphenated across lines are re-joined and footer page numbers are dropped. DOCX goes through mammoth. Web pages are fetched by `/api/fetch-url` (the browser cannot fetch other sites because of CORS) and reduced to readable text.
2. **Chunk.** `chunkPages` splits text recursively, packs pieces up to 500 tokens (about 2,000 characters) and starts the next chunk 80 tokens back, so a sentence on a chunk boundary is in both chunks. Page numbers and headings are mapped from character offsets.
3. **Embed and store.** Chunks are embedded in batches inside a Web Worker and stored with their vectors in IndexedDB. The index is rebuilt from IndexedDB on page load.
4. **Retrieve.** BM25 (k1 = 1.5, b = 0.75, light stemming and stopwords) and brute-force cosine similarity each return their top 20; Reciprocal Rank Fusion merges the two lists; MMR picks 6 diverse passages from the fused list. If the embedding model is unavailable, search falls back to BM25.
5. **Answer.** `/api/chat` sends only those passages to Gemini with a system prompt that requires answers from the context alone, with citations, and streams the reply back as Server-Sent Events.

## Evaluation

25 question-and-answer pairs over the three sample documents, **written by me for this repo** ([app/eval/qa.ts](app/eval/qa.ts)). Each pair names a short evidence phrase from the source; a retrieval counts as a hit when one of the top 6 chunks contains it. MRR is the mean of 1 / rank of the first such chunk.

<!-- eval:start -->
| Retrieval method | Hit rate @6 | MRR |
|---|---|---|
| BM25 only | 25/25 (100%) | 0.780 |
| Vector only | 24/25 (96%) | 0.740 |
| Hybrid (RRF) | 25/25 (100%) | 0.827 |
| Hybrid + MMR (app default) | 25/25 (100%) | 0.801 |

61 chunks in total. Misses: #7 ("How does the melted fuel get up the wick to the flame?") is missed by Vector only. Hybrid retrieval ranks the right passage highest (best MRR). MMR trades a little rank for six passages that do not repeat each other, which matters more for summaries and quizzes than for single-fact questions.

Answer quality (LLM judge run once on 2026-12-19; answers by gemini-flash-lite-latest (28), graded by gemini-flash-lite-latest (25)): **25/25 answers faithful** to their passages, 25/25 match the reference answer, 25/25 include citations, and 3/3 out-of-scope questions were correctly answered with "I couldn't find that in your documents." The same model wrote and graded the answers, so read this as a sanity check rather than an independent measure.
<!-- eval:end -->

Reproduce with `npm run eval` (retrieval, runs the same chunker, BM25 and embedding model in Node, no API key) and `npm run eval:judge` (needs `GEMINI_API_KEY`; it was run once and its output is committed in [app/eval/judge-results.json](app/eval/judge-results.json)).

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, React Router 7, react-markdown + remark-gfm |
| In-browser ML | transformers.js 4 (ONNX Runtime Web, WebAssembly), all-MiniLM-L6-v2 quantized |
| Parsing | pdf.js, mammoth |
| Storage | IndexedDB (idb) |
| Server | Vercel Functions (Node, Web-standard `Request`/`Response`), Gemini API over Server-Sent Events |
| Testing | Vitest, Testing Library, fake-indexeddb, Playwright (real Chrome), Lighthouse |
| CI | GitHub Actions: lint, typecheck, unit tests with coverage, retrieval eval, build, Playwright on the production build |

## Run locally

Requires Node 22+.

```bash
git clone https://github.com/arjunkadampatil/docmind.git
cd docmind/app
npm install
cp .env.example .env    # add GEMINI_API_KEY to enable answers
npm run dev             # http://localhost:5173
```

Without a key the app still works for adding documents and searching; asking a question shows "Chat is not configured on this deployment". A free key is available from Google AI Studio.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server; also serves `/api/*` from the `api/` folder |
| `npm run build` | Typecheck and production build to `dist/` |
| `npm run preview` | Serve the production build on port 4176 (with the production CSP and the API routes) |
| `npm test` | Vitest unit and component tests |
| `npm run test:e2e` | Playwright smoke test against the production build (Chrome, desktop and 360 px) |
| `npm run eval` | Retrieval evaluation (BM25 vs vector vs hybrid) |
| `npm run eval:judge` | LLM-judge faithfulness evaluation (needs `GEMINI_API_KEY`) |
| `npm run data:samples` | Rebuild the three sample documents in `public/samples/` |

### Environment variables

| Variable | Where | Required | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | Vercel project (server only) | Yes, for answers | Gemini API key used by `/api/chat`. Never sent to the browser. |

## API

Both endpoints are Vercel Functions in [app/api](app/api) and are rate-limited per IP.

### `POST /api/chat`

Streams an answer grounded in the passages you send.

```json
{
  "mode": "qa",
  "question": "What is the Calvin cycle?",
  "contexts": [{ "title": "Photosynthesis", "page": null, "text": "In the light-independent reactions..." }],
  "history": [{ "role": "user", "text": "..." }, { "role": "assistant", "text": "..." }]
}
```

- `mode`: `qa`, `summary` or `quiz`. `contexts`: 1 to 12 passages, 4,000 characters each, 32,000 in total. `history`: up to 6 turns. `question`: up to 1,000 characters. Bodies over 64 KB are rejected.
- Response: `text/event-stream` that opens with a `: answering` comment, then `data: {"delta":"..."}` events and `data: {"done":true}` (or `data: {"error":"..."}` if the stream breaks or Gemini takes longer than 45 seconds). Gemini's "thinking" is turned off, and the `x-docmind-model` header says which model answered (`gemini-flash-latest`, or `gemini-flash-lite-latest` when the main model is slow or over quota).
- Errors (JSON `{ "error", "code" }`): `400` invalid input, `413` too large, `429` rate limit (`rate`, 15 requests per 10 minutes) or Gemini quota (`quota`), `503` no key configured (`disabled`) or Gemini overloaded (`busy`), `504` no response from Gemini within 45 seconds (`timeout`), `502` upstream failure.

### `GET /api/chat`

Returns `{ "enabled": true }` when a Gemini key is configured.

### `POST /api/fetch-url`

`{ "url": "https://example.com/article" }` returns `{ "url", "title", "text" }` with the page's readable text.

Safety rules: http and https only, ports 80 and 443 only, no credentials in the URL, and every resolved IP address must be public (loopback, private, link-local, carrier-grade NAT, multicast and reserved ranges are blocked for IPv4 and IPv6, including IPv4-mapped IPv6). Redirects are followed manually (at most 3) and each hop is checked again. HTML, plain text and Markdown only, at most 2 MB, 10-second timeout, 10 imports per 10 minutes per IP. Errors return `422` with a message.

## Tests

**129 Vitest tests** (97% line coverage of `src/lib` and `api`) and **6 Playwright runs** (3 tests at desktop size and 360 px). Lighthouse on the production build: 99 performance on mobile and 100 on desktop, 100 accessibility, best practices and SEO, on both pages.

```bash
npm test                         # unit + component
npx vitest run --coverage        # with coverage
npm run build && npm run test:e2e
```

| Suite | What it covers |
|---|---|
| Unit (Vitest) | Chunking (sizes, overlap, page and heading mapping), BM25, vector search, RRF, MMR, hybrid retrieval and document scoping, citation parsing and linking, PDF text rebuilding, IndexedDB store (fake-indexeddb), SSE parsing, the chat handler with Gemini mocked (validation, rate limit, retries on 429/503, quota message, prompt contents, streaming), and the URL fetcher (private IP blocking, redirect checks, size limit) |
| Component (Testing Library) | Answer rendering with clickable citations, the chunk viewer and the sidebar |
| End-to-end (Playwright) | On the production build in real Chrome at desktop size and 360 px, with `/api/chat` mocked: the three samples are indexed, a sample question gets a streamed answer with a citation, the citation opens the passage with its page number, a DOCX and a Markdown file are uploaded and one is deleted, every page loads, and there are no page errors, console errors or horizontal overflow |

## Sample documents and licences

| Document | Source | Licence |
|---|---|---|
| The Chemical History of a Candle, Lecture I (Michael Faraday, 1861) | [Project Gutenberg eBook #14474](https://www.gutenberg.org/ebooks/14474), typeset as a 9-page PDF for this demo | Public domain |
| Photosynthesis | [Wikipedia](https://en.wikipedia.org/wiki/Photosynthesis), plain-text export of one revision, sections after "See also" removed; the attribution and revision link are inside the file | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| DocMind README | This file | MIT |

Embedding model: [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (Apache-2.0), served from this site.

## Roadmap

- OCR for scanned PDFs (Tesseract in a worker).
- Export a chat as Markdown with its sources.
- A local LLM option (WebGPU) so questions never leave the device either.
- Close the DNS-rebinding window in `/api/fetch-url` by connecting to the IP that was checked.

## Team & credits

Solo project by **Arjun Kadam** ([@arjunkadampatil](https://github.com/arjunkadampatil)): design, front end, retrieval pipeline, serverless functions, evaluation and tests.

Built with open-source work by the pdf.js, mammoth, transformers.js and ONNX Runtime teams, and the sentence-transformers authors of all-MiniLM-L6-v2.

## Licence

[MIT](LICENSE)
