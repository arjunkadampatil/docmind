// Copies the onnxruntime-web WASM runtime that transformers.js needs into public/ort, so the app never loads it from a CDN.
import { copyFileSync, mkdirSync } from 'node:fs';

const from = new URL('../node_modules/onnxruntime-web/dist/', import.meta.url);
const to = new URL('../public/ort/', import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) copyFileSync(new URL(f, from), new URL(f, to));
