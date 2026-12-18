export interface ChatContext { title: string; page: number | null; text: string }
export interface ChatTurn { role: 'user' | 'assistant'; text: string }
export type ChatMode = 'qa' | 'summary' | 'quiz';

export class ChatError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

// Parses a Server-Sent Events body into the JSON payloads of its "data:" lines.
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    let i: number;
    while ((i = buf.indexOf('\n\n')) !== -1) {
      const event = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = event
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('\n');
      if (data) yield JSON.parse(data);
    }
    if (done) break;
  }
}

// Sends the question with ONLY the retrieved passages; streams the answer text through onDelta.
export async function streamChat(
  req: { question: string; mode: ChatMode; contexts: ChatContext[]; history: ChatTurn[] },
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req), signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ChatError('Could not reach the server. Check your connection.', 'network');
  }
  if (!res.ok || !res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    const data = await res.json().catch(() => ({}));
    throw new ChatError(data.error ?? `Request failed (${res.status}).`, data.code);
  }
  for await (const ev of readSse(res.body)) {
    if (typeof ev.delta === 'string') onDelta(ev.delta);
    if (typeof ev.error === 'string') throw new ChatError(ev.error, 'stream');
  }
}

export async function fetchUrl(url: string): Promise<{ url: string; title: string; text: string }> {
  const res = await fetch('/api/fetch-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
  const data = await res.json().catch(() => ({ error: `Request failed (${res.status}).` }));
  if (!res.ok) throw new Error(data.error);
  return data;
}
