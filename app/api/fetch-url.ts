// POST /api/fetch-url: fetches a public web page and returns its readable text, so the browser can index it.
// Guards against SSRF: http(s) only, standard ports, every hostname (and every redirect) must resolve to public IPs.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT = 300_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

const hits = new Map<string, number[]>();
export const RATE = { requests: 10, windowMs: 10 * 60 * 1000 };
export function rateLimited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE.windowMs);
  const blocked = recent.length >= RATE.requests;
  if (!blocked) recent.push(now);
  hits.set(ip, recent);
  return blocked;
}
export const resetRateLimit = () => hits.clear();

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
}

const V4_BLOCKED: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
];

export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKED.some(([base, bits]) => (n >>> (32 - bits)) === (ipv4ToInt(base) >>> (32 - bits)));
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || /^ff/.test(lower) || lower.startsWith('64:ff9b:') || lower.startsWith('2001:db8');
  }
  return true;
}

export async function checkUrl(raw: string, resolve = lookup): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That is not a valid URL.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Only http and https links are supported.');
  if (url.username || url.password) throw new Error('Links with credentials are not allowed.');
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Only standard web ports are allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) throw new Error('That address is not allowed.');
  const addrs = isIP(host) ? [{ address: host }] : await resolve(host, { all: true, verbatim: true }).catch(() => []);
  if (!addrs.length) throw new Error('Could not resolve that host.');
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error('That address is not allowed.');
  return url;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

export function htmlToText(html: string): { title: string; text: string } {
  const decode = (s: string) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  const main = html.match(/<(main|article)[\s>][\s\S]*<\/\1>/i)?.[0] ?? html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html;
  const text = decode(
    main
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|aside|form|header)[\s>][\s\S]*?<\/\1>/gi, '')
      .replace(/<h([1-4])[^>]*>/gi, (_m, n: string) => `\n\n${'#'.repeat(Number(n))} `)
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<(br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|article|h[1-6]|li|tr|table|blockquote|pre|ul|ol|dd|dt)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text };
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('That page is larger than 2 MB.');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function fetchReadable(raw: string, resolve = lookup): Promise<{ url: string; title: string; text: string }> {
  let url = await checkUrl(raw, resolve);
  for (let hop = 0; ; hop++) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'DocMind/1.0 (+https://github.com/arjunkadampatil/docmind)', accept: 'text/html,text/plain,text/markdown' },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (hop >= MAX_REDIRECTS) throw new Error('Too many redirects.');
      url = await checkUrl(new URL(res.headers.get('location')!, url).toString(), resolve);
      continue;
    }
    if (!res.ok) throw new Error(`The page returned HTTP ${res.status}.`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/(html|plain|markdown)|application\/xhtml/.test(type)) throw new Error('Only HTML and plain-text pages can be imported.');
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('That page is larger than 2 MB.');
    const body = await readLimited(res);
    const { title, text } = /html/.test(type) ? htmlToText(body) : { title: '', text: body.trim() };
    if (text.length < 200) throw new Error('Not enough readable text on that page.');
    return { url: url.toString(), title: title || url.hostname, text: text.slice(0, MAX_TEXT) };
  }
}

export async function POST(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return json({ error: 'Too many imports. Try again in a few minutes.' }, 429);
  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON.' }, 400);
  }
  if (typeof body.url !== 'string' || body.url.length > 2000) return json({ error: 'url is required.' }, 400);
  try {
    return json(await fetchReadable(body.url.trim()));
  } catch (e) {
    const message = e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'The page took too long to respond.';
    return json({ error: message }, 422);
  }
}
