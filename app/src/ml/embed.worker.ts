import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import type { WorkerRequest, WorkerResponse } from './protocol';

// Everything is served by this site: the model files from /models and the WASM runtime from /ort.
// The model is configured as "remote" on our own origin: transformers.js then checks files with a 1-byte range
// request, whereas its local-path mode downloads the whole 22 MB model once just to read its size.
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = `${self.location.origin}/models/`;
env.remotePathTemplate = '{model}/';
env.backends.onnx.wasm!.wasmPaths = { mjs: '/ort/ort-wasm-simd-threaded.mjs', wasm: '/ort/ort-wasm-simd-threaded.wasm' };
env.backends.onnx.wasm!.numThreads = 1;

export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
const post = (msg: WorkerResponse) => self.postMessage(msg);

let extractor: Promise<FeatureExtractionPipeline> | null = null;

function load(): Promise<FeatureExtractionPipeline> {
  extractor ??= pipeline('feature-extraction', MODEL_ID, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.file?.endsWith('.onnx') && p.total) post({ type: 'progress', loaded: p.loaded ?? 0, total: p.total });
    },
  }) as Promise<FeatureExtractionPipeline>;
  extractor.catch(() => (extractor = null));
  return extractor;
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    const fe = await load();
    const vectors: number[][] = [];
    for (let i = 0; i < data.texts.length; i += 16) {
      const out = await fe(data.texts.slice(i, i + 16), { pooling: 'mean', normalize: true });
      vectors.push(...(out.tolist() as number[][]));
    }
    post({ type: 'result', id: data.id, vectors });
  } catch (e) {
    post({ type: 'error', id: data.type === 'embed' ? data.id : undefined, message: e instanceof Error ? e.message : String(e) });
  }
};
