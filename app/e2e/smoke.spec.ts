import { Document, Packer, Paragraph } from 'docx';
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_QUESTIONS } from '../src/data/samples';

// Fails the test on any uncaught page error or console error.
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  return errors;
}

async function noHorizontalOverflow(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, 'page is wider than the screen').toBeLessThanOrEqual(page.viewportSize()!.width);
}

// Stands in for Gemini: streams a cited answer in a few SSE events.
async function mockChat(page: Page, requests: unknown[] = []) {
  await page.route('**/api/chat', async (route) => {
    requests.push(route.request().postDataJSON());
    const parts = ['The melted wax rises ', 'up the wick while the ', 'cooler air keeps the rim solid, ', 'so the top stays cup-shaped [1].'];
    const body = parts.map((delta) => `data: ${JSON.stringify({ delta })}\n\n`).join('') + 'data: {"done":true}\n\n';
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
  });
}

async function openDocs(page: Page) {
  const toggle = page.getByRole('button', { name: /^Documents \(/ });
  if (await toggle.isVisible()) await toggle.click();
}

test('ask about a sample document and open the cited passage', async ({ page }) => {
  const errors = watchErrors(page);
  const requests: Array<{ question: string; contexts: Array<{ title: string; text: string }> }> = [];
  await mockChat(page, requests);
  await page.goto('/');
  await expect(page.getByText('Documents stay on your device').first()).toBeVisible();

  await openDocs(page);
  await expect(page.getByTestId('doc-item')).toHaveCount(3, { timeout: 150_000 });
  for (const count of await page.getByTestId('chunk-count').allTextContents()) expect(parseInt(count)).toBeGreaterThan(0);

  await page.getByLabel('Your question').fill(SAMPLE_QUESTIONS[0]);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();

  const answer = page.getByTestId('answer');
  await expect(answer).toContainText('so the top stays cup-shaped');
  expect(requests[0].question).toBe(SAMPLE_QUESTIONS[0]);
  expect(requests[0].contexts.length).toBeGreaterThan(0);
  expect(requests[0].contexts.length).toBeLessThanOrEqual(6);
  expect(requests[0].contexts[0].title).toMatch(/Candle/);

  const citation = page.getByTestId('citation').first();
  await expect(citation).toHaveText('1');
  await citation.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('chunk-page')).toHaveText(/^Page \d+/);
  await expect(dialog.getByTestId('chunk-text').locator('mark').first()).toBeVisible();
  await noHorizontalOverflow(page);
  await dialog.getByRole('button', { name: 'Close source' }).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('upload a DOCX and a Markdown file, then delete one', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await openDocs(page);
  const doc = new Document({
    sections: [{ children: ['Field notes on tidal pools.', 'Sea anemones close their tentacles when the tide goes out to keep moisture in.'].map((t) => new Paragraph(t)) }],
  });
  await page.getByTestId('file-input').setInputFiles([
    { name: 'tide-pools.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: await Packer.toBuffer(doc) },
    { name: 'glossary.md', mimeType: 'text/markdown', buffer: Buffer.from('# Glossary\n\n## Littoral zone\n\nThe part of a sea or lake that is close to the shore.\n') },
  ]);
  const items = page.getByTestId('doc-item');
  await expect(items.filter({ hasText: 'tide pools' })).toBeVisible({ timeout: 150_000 });
  await expect(items.filter({ hasText: 'glossary' })).toBeVisible({ timeout: 150_000 });
  await page.getByRole('button', { name: 'Delete glossary' }).click();
  await expect(items.filter({ hasText: 'glossary' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('every page works', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chat with your documents');
  await noHorizontalOverflow(page);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('link', { name: 'How it works' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How DocMind works');
  await expect(page.getByRole('table')).toBeVisible();
  await noHorizontalOverflow(page);
  await nav.getByRole('link', { name: 'Chat' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chat with your documents');
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect(errors).toEqual([]);
});
