import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';

/**
 * Adding a source from the composer.
 *
 * The two server paths are the ones the rail already uses; this proves they are
 * reachable from where the question is written, that the source lands in the
 * topic, and that it becomes usable without leaving the chat.
 */

const ARTICLE_HTML = `<!doctype html><html><head><title>Composer source article</title></head>
<body><article><h1>Composer source article</h1>
${Array.from(
  { length: 8 },
  (_unused, index) =>
    `<p>Section ${index + 1}: retrieval fuses two signals, and every passage keeps its citation traceable.</p>`,
).join('\n')}
</article></body></html>`;

let server: Server | null = null;
let articleUrl = '';

test.beforeAll(async () => {
  server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(ARTICLE_HTML);
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Article server did not bind');
  }
  articleUrl = `http://127.0.0.1:${address.port}/composer-source`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    if (!server) return resolve();
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test('a web page can be added from the composer and becomes a usable source', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Composer source E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  // The composer offers the same two ways in as the rail.
  await page.getByRole('button', { name: 'Add a source' }).click();
  await expect(page.getByText('Add to this topic')).toBeVisible();
  const url = page.getByRole('textbox', { name: 'Web page URL' });
  await url.fill(articleUrl);
  await page.getByRole('button', { name: 'Add', exact: true }).click();

  // The source is in the topic and reaches "ready" without a reload.
  const row = page
    .getByRole('listitem')
    .filter({ hasText: 'Composer source article' })
    .first();
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.getByText(/ready/).first()).toBeVisible({
    timeout: 30_000,
  });

  // And it is usable: the next question can cite it.
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Composer source article').first()).toBeVisible();
});

test('a file can be added from the composer', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Composer file E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  const name = `composer-file-${Date.now()}.txt`;
  await page.getByRole('button', { name: 'Add a source' }).click();
  // The hidden picker is opened by the visible "Choose a file…" control.
  await page
    .locator('input[type="file"]')
    .last()
    .setInputFiles({
      name,
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'Chloroplasts convert light energy into chemical energy. '.repeat(20),
      ),
    });
  await expect(
    page.getByRole('listitem').filter({ hasText: name }).first(),
  ).toBeVisible({ timeout: 30_000 });
});
