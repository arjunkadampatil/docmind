/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { defaultClientConditions, defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import * as chat from './api/chat.ts';
import * as fetchUrl from './api/fetch-url.ts';
import vercel from './vercel.json' with { type: 'json' };

const prodHeaders = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
const ROUTES: Record<string, { GET?: () => Promise<Response>; POST?: (r: Request) => Promise<Response> }> = { '/api/chat': chat, '/api/fetch-url': fetchUrl };

// Serves the api/ functions in `vite dev` and `vite preview` the way Vercel does, including streamed responses.
function apiRoutes(): Plugin {
  const handle: Connect.NextHandleFunction = async (req: IncomingMessage, res: ServerResponse, next) => {
    const route = ROUTES[req.url?.split('?')[0] ?? ''];
    if (!route) return next();
    const fn = req.method === 'POST' ? route.POST : req.method === 'GET' ? route.GET : undefined;
    if (!fn) {
      res.writeHead(405).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const request = new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    });
    const response = await fn(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body as never).pipe(res);
    else res.end();
  };
  return { name: 'api-routes', configureServer: (s) => void s.middlewares.use(handle), configurePreviewServer: (s) => void s.middlewares.use(handle) };
}

function preloadFonts(): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml(_html, ctx) {
      const files = Object.keys(ctx.bundle ?? {}).filter((f) => /(inter|plus-jakarta-sans)-latin-wght-normal-.*\.woff2$/.test(f));
      return files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `/${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' }));
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make GEMINI_API_KEY from app/.env visible to the api functions during local dev/preview.
  Object.assign(process.env, loadEnv(mode, process.cwd(), 'GEMINI_'));
  return {
    plugins: [react(), tailwindcss(), apiRoutes(), preloadFonts()],
    // onnxruntime-web build that loads its WASM from /ort instead of bundling a 27 MB copy.
    resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
    worker: { format: 'es' },
    preview: { headers: prodHeaders },
    build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
      coverage: { provider: 'v8', include: ['src/lib/**', 'api/**'], exclude: ['**/*.test.ts'] },
    },
  };
});
