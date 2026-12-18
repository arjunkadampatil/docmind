export type WorkerRequest = { type: 'embed'; id: number; texts: string[] };

export type WorkerResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'result'; id: number; vectors: number[][] }
  | { type: 'error'; id?: number; message: string };
