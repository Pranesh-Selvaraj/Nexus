import { expect, test } from '@playwright/test';

/**
 * A highlight is a note line that remembers where it came from.
 *
 * Highlighting a passage in the evidence dock stores the passage with its source
 * document; in Notes it shows that source and a jump back — which opens the
 * document beside the chat at the passage's page.
 */
test('a highlighted passage links back to its source', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Highlight source E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  const documentName = `highlight-${Date.now()}.txt`;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: documentName,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'highlight-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // Citation → evidence dock → Highlight the passage.
  await page.getByRole('button', { name: 'Open source 1' }).first().click();
  const dock = page.getByRole('dialog', { name: 'Evidence', exact: true });
  await expect(dock).toBeVisible();
  await dock.getByRole('button', { name: 'Highlight' }).first().click();
  await expect(page.getByText('Highlight saved to Notes')).toBeVisible({
    timeout: 10_000,
  });
  await dock.getByRole('button', { name: 'Close evidence' }).click();

  // Practice → Notes: the highlight shows the source it came from.
  await page.getByRole('radio', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Notes' }).click();
  const sourceLink = page
    .getByRole('button', { name: new RegExp(`${documentName}.*→`) })
    .first();
  await expect(sourceLink).toBeVisible({ timeout: 15_000 });

  // Jumping back opens the source pane in the Learn tab at that document.
  await sourceLink.click();
  const pane = page.getByRole('region', { name: 'Source', exact: true });
  await expect(pane).toBeVisible({ timeout: 15_000 });
  await expect(pane.getByRole('heading', { level: 2 })).toHaveText(
    documentName,
  );
});

test('a passage can become a quiz in one click', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Passage quiz E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `passage-quiz-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'passage-quiz-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // Citation → evidence dock → Quiz me on the passage → Practice runner.
  await page.getByRole('button', { name: 'Open source 1' }).first().click();
  const dock = page.getByRole('dialog', { name: 'Evidence', exact: true });
  await expect(dock).toBeVisible();
  await dock.getByRole('button', { name: 'Quiz me' }).first().click();

  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible({ timeout: 30_000 });
});
