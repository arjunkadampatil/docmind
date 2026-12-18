// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkUrl, fetchReadable, htmlToText, isPrivateIp, MAX_BYTES, POST, RATE, rateLimited, resetRateLimit } from './fetch-url';

type Resolver = Parameters<typeof checkUrl>[1];
const resolver = (table: Record<string, string[]>) => (async (host: string) => (table[host] ?? []).map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))) as unknown as Resolver;
const dns = resolver({ 'example.org': ['93.184.215.14'], 'evil.test': ['127.0.0.1'], 'mixed.test': ['93.184.215.14', '10.1.2.3'], 'v6.test': ['::ffff:192.168.1.1'], 'cdn.example.org': ['93.184.215.15'] });
const ARTICLE = `<html><head><title>Tide &amp; pools</title><style>p{}</style></head><body><nav>Menu</nav><main><h1>Tide pools</h1><p>${'Sea anemones close up when the tide goes out. '.repeat(8)}</p><script>alert(1)</script></main><footer>(c)</footer></body></html>`;

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => resetRateLimit());

describe('isPrivateIp', () => {
  it.each(['127.0.0.1', '10.0.0.5', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fd00::1', 'fe80::1', 'ff02::1', '::ffff:10.0.0.1', '64:ff9b::1', 'not-an-ip'])('blocks %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(true);
  });
  it.each(['93.184.215.14', '8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])('allows %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(false);
  });
});

describe('checkUrl', () => {
  it('accepts public http(s) URLs', async () => {
    await expect(checkUrl('https://example.org/a', dns)).resolves.toBeInstanceOf(URL);
    await expect(checkUrl('http://93.184.215.14/', dns)).resolves.toBeInstanceOf(URL);
  });
  it.each([
    ['not a url', 'not a valid URL'],
    ['ftp://example.org/', 'Only http and https'],
    ['file:///etc/passwd', 'Only http and https'],
    ['https://user:pw@example.org/', 'credentials'],
    ['https://example.org:8080/', 'standard web ports'],
    ['http://localhost/', 'not allowed'],
    ['http://printer.local/', 'not allowed'],
    ['http://127.0.0.1/', 'not allowed'],
    ['http://[::1]/', 'not allowed'],
    ['http://evil.test/', 'not allowed'],
    ['http://mixed.test/', 'not allowed'],
    ['http://v6.test/', 'not allowed'],
    ['http://nowhere.test/', 'Could not resolve'],
  ])('rejects %s', async (url, message) => {
    await expect(checkUrl(url, dns)).rejects.toThrow(message);
  });
});

describe('htmlToText', () => {
  it('keeps the main content and headings, drops scripts, styles and chrome, decodes entities', () => {
    const { title, text } = htmlToText(ARTICLE);
    expect(title).toBe('Tide & pools');
    expect(text.startsWith('# Tide pools\nSea anemones')).toBe(true);
    expect(text).not.toMatch(/alert|Menu|\(c\)|p\{\}/);
    expect(htmlToText('<body><p>a&#39;b &#x263A; &bogus;</p><ul><li>one<li>two</ul></body>').text).toBe("a'b ☺ &bogus;\n\n- one\n- two");
  });
});

describe('fetchReadable', () => {
  it('fetches a page and returns readable text', async () => {
    vi.stubGlobal('fetch', async () => new Response(ARTICLE, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    const r = await fetchReadable('https://example.org/tide', dns);
    expect(r).toMatchObject({ url: 'https://example.org/tide', title: 'Tide & pools' });
    expect(r.text).toContain('Sea anemones');
  });
  it('re-checks every redirect hop', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://cdn.example.org/x' } }))
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: 'http://evil.test/admin' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('not allowed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });
  it('stops after too many redirects', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 302, headers: { location: '/again' } }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('Too many redirects');
  });
  it('rejects non-text, too large, failing and nearly empty pages', async () => {
    vi.stubGlobal('fetch', async () => new Response('x', { headers: { 'content-type': 'application/pdf' } }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('Only HTML');
    vi.stubGlobal('fetch', async () => new Response('x', { headers: { 'content-type': 'text/html', 'content-length': String(MAX_BYTES + 1) } }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('larger than 2 MB');
    vi.stubGlobal('fetch', async () => new Response('x'.repeat(MAX_BYTES + 10), { headers: { 'content-type': 'text/plain' } }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('larger than 2 MB');
    vi.stubGlobal('fetch', async () => new Response('gone', { status: 404 }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('HTTP 404');
    vi.stubGlobal('fetch', async () => new Response('<p>short</p>', { headers: { 'content-type': 'text/html' } }));
    await expect(fetchReadable('https://example.org/', dns)).rejects.toThrow('Not enough readable text');
  });
});

describe('POST /api/fetch-url', () => {
  const post = (body: string, ip = '9.9.9.9') => POST(new Request('http://localhost/api/fetch-url', { method: 'POST', headers: { 'x-forwarded-for': ip }, body }));
  it('validates input and reports blocked addresses as 422', async () => {
    expect((await post('{')).status).toBe(400);
    expect((await post('{"url":5}')).status).toBe(400);
    const res = await post('{"url":"http://127.0.0.1/"}');
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'That address is not allowed.' });
  });
  it('rate-limits per IP', async () => {
    for (let i = 0; i < RATE.requests; i++) expect(rateLimited('1.1.1.1', i)).toBe(false);
    expect(rateLimited('1.1.1.1', 100)).toBe(true);
    expect(rateLimited('1.1.1.1', RATE.windowMs + 100)).toBe(false);
    for (let i = 0; i < RATE.requests; i++) await post('{"url":"http://localhost/"}', '2.2.2.2');
    expect((await post('{"url":"http://localhost/"}', '2.2.2.2')).status).toBe(429);
  });
});
