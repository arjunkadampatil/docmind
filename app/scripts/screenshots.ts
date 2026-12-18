// Captures README screenshots from a running preview server: npm run build && npm run preview, then npm run screenshots.
// /api/chat is answered by a fixed reply so the screenshots do not need a Gemini key.
import { chromium, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { SAMPLE_QUESTIONS } from '../src/data/samples';

const BASE = process.env.BASE_URL ?? 'http://localhost:4176';
const OUT = new URL('../../docs/screenshots/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: new URL(`${name}.png`, OUT).pathname.slice(1) });

const ANSWER = [
  'The cup forms because of the **ascending current of air** around the candle [2].',
  '',
  '- The heat of the flame makes air rise and flow up the sides of the candle, which **cools the outer edge** so it stays solid [2].',
  '- The wax inside the rim melts, because the flame runs down the wick as far as it can [2].',
  '- If the current blows from one side, the cup becomes lop-sided and the melted fuel runs over, which is why oddly shaped candles **gutter** [2].',
].join('\n');

async function ask(page: Page) {
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: ANSWER.split(/(?<= )/).map((delta) => `data: ${JSON.stringify({ delta })}\n\n`).join('') + 'data: {"done":true}\n\n',
    }),
  );
  await page.goto(BASE);
  const toggle = page.getByRole('button', { name: /^Documents \(/ });
  if (await toggle.isVisible()) {
    await toggle.click();
    await page.getByTestId('doc-item').nth(2).waitFor({ timeout: 150_000 });
    await toggle.click();
  } else await page.getByTestId('doc-item').nth(2).waitFor({ timeout: 150_000 });
  await page.getByLabel('Your question').fill(SAMPLE_QUESTIONS[0]);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByRole('button', { name: 'Copy answer' }).waitFor();
}

const browser = await chromium.launch({ channel: 'chrome' });
for (const scheme of ['light', 'dark'] as const) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5, colorScheme: scheme });
  const page = await ctx.newPage();
  await ask(page);
  if (scheme === 'light') {
    await page.getByTestId('citation').first().click();
    await page.getByRole('dialog').waitFor();
  }
  await shot(page, `chat-${scheme}`);
  await ctx.close();
}
const mobile = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true });
const page = await mobile.newPage();
await ask(page);
await page.getByTestId('answer').evaluate((el) => el.scrollIntoView({ block: 'start' }));
await page.evaluate(() => window.scrollBy(0, -80));
await shot(page, 'mobile');
await browser.close();
console.log('screenshots written to docs/screenshots');
