import type { WorkerRequest, WorkerResponse } from './protocol';

export type ModelStatus = { state: 'idle' } | { state: 'loading'; progress: number } | { state: 'ready' } | { state: 'error'; message: string };

type Listener = (s: ModelStatus) => void;

// One shared worker for the app. The model loads lazily on the first embed() call and is then cached by the browser.
class EmbeddingClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: number[][]) => void; reject: (e: Error) => void }>();
  private listeners = new Set<Listener>();
  private cache = new Map<string, number[]>();
  status: ModelStatus = { state: 'idle' };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private setStatus(s: ModelStatus) {
    this.status = s;
    this.listeners.forEach((fn) => fn(s));
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === 'progress') this.setStatus({ state: 'loading', progress: data.loaded / data.total });
      else if (data.type === 'result') {
        if (this.status.state !== 'ready') this.setStatus({ state: 'ready' });
        this.pending.get(data.id)?.resolve(data.vectors);
        this.pending.delete(data.id);
      } else {
        this.setStatus({ state: 'error', message: data.message });
        const targets = data.id === undefined ? [...this.pending.keys()] : [data.id];
        for (const id of targets) {
          this.pending.get(id)?.reject(new Error(data.message));
          this.pending.delete(id);
        }
      }
    };
    w.onerror = (e) => this.setStatus({ state: 'error', message: e.message || 'Model worker failed to start' });
    this.worker = w;
    return w;
  }


  private send(msg: WorkerRequest) {
    this.ensureWorker().postMessage(msg);
  }

  async embed(texts: string[]): Promise<number[][]> {
    const todo = [...new Set(texts.filter((t) => !this.cache.has(t)))];
    if (todo.length) {
      if (this.status.state === 'idle' || this.status.state === 'error') this.setStatus({ state: 'loading', progress: 0 });
      const id = this.nextId++;
      const vectors = await new Promise<number[][]>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        this.send({ type: 'embed', id, texts: todo });
      });
      todo.forEach((t, i) => this.cache.set(t, vectors[i]));
    }
    return texts.map((t) => this.cache.get(t)!);
  }
}

export const embeddings = new EmbeddingClient();
