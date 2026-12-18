import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChatError, streamChat, type ChatMode, type ChatTurn } from './lib/api';
import type { Mode } from './lib/retrieve';
import type { ChunkRecord } from './lib/store';
import { embeddings } from './ml/client';
import { useLibrary } from './library';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode: ChatMode;
  sources?: ChunkRecord[];
  status?: 'retrieving' | 'streaming' | 'done' | 'error';
  error?: string;
}

export interface Settings { mode: Mode; mmr: boolean; scope: string | null }

interface Chat {
  messages: Message[];
  busy: boolean;
  settings: Settings;
  setSettings: (s: Settings) => void;
  ask: (question: string) => Promise<void>;
  summarize: (docId: string) => Promise<void>;
  quiz: (docId: string) => Promise<void>;
  stop: () => void;
  clear: () => void;
}

const Ctx = createContext<Chat | null>(null);
export const MEMORY_TURNS = 3;
const MAX_DOC_CHUNKS = 10;

const uid = () => Math.random().toString(36).slice(2);

// Evenly spaced chunks across a document, for whole-document tasks (summary, quiz).
// eslint-disable-next-line react-refresh/only-export-components
export function sampleChunks<T>(chunks: T[], n = MAX_DOC_CHUNKS): T[] {
  if (chunks.length <= n) return chunks;
  return Array.from({ length: n }, (_, i) => chunks[Math.round((i * (chunks.length - 1)) / (n - 1))]);
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { index, chunks, docs } = useLibrary();
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<Settings>({ mode: 'hybrid', mmr: true, scope: null });
  const abort = useRef<AbortController | null>(null);

  const patch = (id: string, p: Partial<Message>) => setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const send = useCallback(
    async (prompt: string, display: string, mode: ChatMode, pick: () => Promise<ChunkRecord[]>) => {
      const history: ChatTurn[] = messages
        .filter((m) => m.status !== 'error' && m.text)
        .slice(-MEMORY_TURNS * 2)
        .map((m) => ({ role: m.role, text: m.text }));
      const answerId = uid();
      setMessages((ms) => [...ms, { id: uid(), role: 'user', text: display, mode }, { id: answerId, role: 'assistant', text: '', mode, status: 'retrieving' }]);
      setBusy(true);
      const controller = new AbortController();
      abort.current = controller;
      try {
        const sources = await pick();
        if (!sources.length) {
          patch(answerId, { status: 'done', text: 'There are no documents to search yet. Add one from the sidebar (or restore the samples) and ask again.' });
          return;
        }
        patch(answerId, { sources, status: 'streaming' });
        const title = (id: string) => docs.find((d) => d.id === id)?.title ?? 'Document';
        let text = '';
        await streamChat(
          { question: prompt, mode, history, contexts: sources.map((c) => ({ title: title(c.docId), page: c.page, text: c.text })) },
          (delta) => {
            text += delta;
            patch(answerId, { text });
          },
          controller.signal,
        );
        patch(answerId, { status: 'done' });
      } catch (e) {
        if ((e as Error).name === 'AbortError') patch(answerId, { status: 'done' });
        else patch(answerId, { status: 'error', error: e instanceof ChatError || e instanceof Error ? e.message : String(e) });
      } finally {
        setBusy(false);
        abort.current = null;
      }
    },
    [messages, docs],
  );

  const value = useMemo<Chat>(() => {
    const docChunks = (docId: string) => [...chunks.values()].filter((c) => c.docId === docId).sort((a, b) => a.index - b.index);
    const docTitle = (docId: string) => docs.find((d) => d.id === docId)?.title ?? 'this document';
    return {
      messages,
      busy,
      settings,
      setSettings,
      ask: (question) =>
        send(question, question, 'qa', async () => {
          if (!index) return [];
          const [vec] = settings.mode === 'bm25' ? [null] : await embeddings.embed([question]).catch(() => [null]);
          const ids = index.search(question, vec, { mode: settings.mode, useMmr: settings.mmr, docIds: settings.scope ? [settings.scope] : undefined });
          return ids.map((id) => chunks.get(id)!).filter(Boolean);
        }),
      summarize: (docId) => send(`the document "${docTitle(docId)}"`, `Summarize "${docTitle(docId)}"`, 'summary', async () => sampleChunks(docChunks(docId))),
      quiz: (docId) => send(`the document "${docTitle(docId)}"`, `Generate 10 quiz questions on "${docTitle(docId)}"`, 'quiz', async () => sampleChunks(docChunks(docId))),
      stop: () => abort.current?.abort(),
      clear: () => setMessages([]),
    };
  }, [messages, busy, settings, send, index, chunks, docs]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChat(): Chat {
  const v = useContext(Ctx);
  if (!v) throw new Error('useChat outside provider');
  return v;
}
