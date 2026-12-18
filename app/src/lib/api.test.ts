import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatError, fetchUrl, readSse, streamChat } from './api';

const stream = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of parts) c.enqueue(new TextEncoder().encode(p));
      c.close();
    },
  });
const sseResponse = (...parts: string[]) => new Response(stream(...parts), { headers: { 'content-type': 'text/event-stream' } });
const req = { question: 'q', mode: 'qa' as const, contexts: [{ title: 't', page: 1, text: 'x' }], history: [] };

afterEach(() => vi.unstubAllGlobals());

describe('readSse', () => {
  it('parses events split across network chunks', async () => {
    const out = [];
    for await (const ev of readSse(stream('data: {"delta":"Hel', 'lo"}\n\ndata: {"del', 'ta":" world"}\n\n', 'data: {"done":true}\n\n'))) out.push(ev);
    expect(out).toEqual([{ delta: 'Hello' }, { delta: ' world' }, { done: true }]);
  });
});

describe('streamChat', () => {
  it('posts the request and streams deltas', async () => {
    const fetchMock = vi.fn(async () => sseResponse('data: {"delta":"A"}\n\n', 'data: {"delta":"B [1]"}\n\ndata: {"done":true}\n\n'));
    vi.stubGlobal('fetch', fetchMock);
    let text = '';
    await streamChat(req, (d) => (text += d));
    expect(text).toBe('AB [1]');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/chat');
    expect(JSON.parse(init.body as string)).toEqual(req);
  });
  it('surfaces the server error message and code', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: 'Quota used up', code: 'quota' }, { status: 429 }));
    await expect(streamChat(req, () => {})).rejects.toMatchObject({ message: 'Quota used up', code: 'quota' });
  });
  it('throws a ChatError for an error event mid-stream', async () => {
    vi.stubGlobal('fetch', async () => sseResponse('data: {"delta":"Par"}\n\ndata: {"error":"Interrupted"}\n\n'));
    await expect(streamChat(req, () => {})).rejects.toBeInstanceOf(ChatError);
  });
  it('reports network failures but passes aborts through', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(streamChat(req, () => {})).rejects.toMatchObject({ code: 'network' });
    vi.stubGlobal('fetch', async () => {
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(streamChat(req, () => {})).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('fetchUrl', () => {
  it('returns the page or throws its error', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ url: 'https://x.org/', title: 'X', text: 'body' }));
    await expect(fetchUrl('https://x.org')).resolves.toMatchObject({ title: 'X' });
    vi.stubGlobal('fetch', async () => Response.json({ error: 'That address is not allowed.' }, { status: 422 }));
    await expect(fetchUrl('http://10.0.0.1')).rejects.toThrow('That address is not allowed.');
  });
});
