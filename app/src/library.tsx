import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SAMPLES } from './data/samples';
import { fetchUrl } from './lib/api';
import { buildDocument } from './lib/ingest';
import { readFile, titleFromFile, type DocKind } from './lib/parse';
import type { PageText } from './lib/chunk';
import { SearchIndex } from './lib/retrieve';
import { allChunks, deleteDoc, listDocs, saveDoc, type ChunkRecord, type DocRecord } from './lib/store';
import { embeddings } from './ml/client';

export interface Job { id: string; label: string; progress: number; error?: string }

interface Library {
  ready: boolean;
  docs: DocRecord[];
  chunks: Map<string, ChunkRecord>;
  index: SearchIndex | null;
  jobs: Job[];
  addFile: (file: File) => Promise<void>;
  addUrl: (url: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restoreSamples: () => Promise<void>;
  dismissJob: (id: string) => void;
}

const Ctx = createContext<Library | null>(null);
const SEEDED = 'docmind:seeded';
const embed = (texts: string[]) => embeddings.embed(texts);

// Seeding downloads the samples and the 23 MB model, so it waits until the page has loaded and painted
// (the load event can fire before React's first paint, hence the extra second).
const whenIdle = () =>
  new Promise<void>((resolve) => {
    const idle = () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(() => resolve(), { timeout: 2000 }) : resolve()), 1000);
    if (document.readyState === 'complete') idle();
    else addEventListener('load', idle, { once: true });
  });

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [chunkList, setChunkList] = useState<ChunkRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const seeding = useRef(false);

  const refresh = useCallback(async () => {
    const [d, c] = await Promise.all([listDocs(), allChunks()]);
    setDocs(d);
    setChunkList(c);
  }, []);

  const run = useCallback(
    async (label: string, work: (progress: (p: number) => void) => Promise<{ doc: DocRecord; chunks: ChunkRecord[] }>) => {
      const id = `${Date.now()}-${Math.random()}`;
      const update = (patch: Partial<Job>) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));
      setJobs((js) => [...js, { id, label, progress: 0 }]);
      try {
        const { doc, chunks } = await work((progress) => update({ progress }));
        await saveDoc(doc, chunks);
        await refresh();
        setJobs((js) => js.filter((j) => j.id !== id));
      } catch (e) {
        update({ error: e instanceof Error ? e.message : String(e) });
      }
    },
    [refresh],
  );

  const ingest = useCallback(
    (input: { title: string; kind: DocKind; pages: PageText[]; source?: string; sample?: boolean; id?: string }, progress: (p: number) => void) =>
      buildDocument(input, embed, progress),
    [],
  );

  const loadSamples = useCallback(async () => {
    await Promise.all(
      SAMPLES.map((s) =>
        run(`Indexing sample: ${s.title}`, async (progress) => {
          const blob = await (await fetch(s.file)).blob();
          const { pages } = await readFile(new File([blob], s.file.split('/').pop()!, { type: s.kind === 'pdf' ? 'application/pdf' : 'text/markdown' }));
          return ingest({ id: s.id, title: s.title, kind: s.kind, pages, source: s.link, sample: true }, progress);
        }),
      ),
    );
  }, [ingest, run]);

  useEffect(() => {
    (async () => {
      await refresh();
      setReady(true);
      if (seeding.current || localStorage.getItem(SEEDED) || (await listDocs()).length > 0) return;
      seeding.current = true;
      await whenIdle();
      await loadSamples();
      localStorage.setItem(SEEDED, '1');
    })().catch(() => setReady(true));
  }, [refresh, loadSamples]);

  const value = useMemo<Library>(() => {
    const chunks = new Map(chunkList.map((c) => [c.id, c]));
    return {
      ready,
      docs,
      chunks,
      index: chunkList.length ? new SearchIndex(chunkList) : null,
      jobs,
      addFile: (file) =>
        run(`Indexing ${file.name}`, async (progress) => {
          const { kind, pages } = await readFile(file);
          return ingest({ title: titleFromFile(file.name), kind, pages }, progress);
        }),
      addUrl: (url) =>
        run(`Importing ${url}`, async (progress) => {
          const page = await fetchUrl(url);
          return ingest({ title: page.title, kind: 'url', pages: [{ page: null, text: page.text }], source: page.url }, progress);
        }),
      remove: async (id) => {
        await deleteDoc(id);
        await refresh();
      },
      restoreSamples: async () => {
        await Promise.all(SAMPLES.map((s) => deleteDoc(s.id)));
        await loadSamples();
      },
      dismissJob: (id) => setJobs((js) => js.filter((j) => j.id !== id)),
    };
  }, [ready, docs, chunkList, jobs, run, ingest, refresh, loadSamples]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLibrary(): Library {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLibrary outside provider');
  return v;
}

