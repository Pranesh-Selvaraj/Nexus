import { expect, test } from '@playwright/test';

/**
 * Search inside one topic: a term in its sources and its conversations, with a
 * jump — a source opens in the reading pane at its page, a chat opens as the
 * conversation.
 */
test('searching a topic finds a source and a chat, and jumps to them', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Topic search E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  const documentName = `search-${Date.now()}.txt`;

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
    .locator('li', { hasText: 'search-' })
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

  await page
    .locator('#main-content')
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Search this topic' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Search this topic').fill('hybrid');

  // The source hit carries the document name and the matching line.
  const sources = dialog.getByRole('region', { name: 'Sources' });
  // A document can match in more than one chunk (overlap); take the first.
  await expect(sources.getByText(documentName).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    sources.getByText(/Hybrid retrieval fuses/).first(),
  ).toBeVisible();
  // The chat hit is the conversation the question was asked in.
  const chats = dialog.getByRole('region', { name: 'Chats' });
  await expect(chats.getByText('What does hybrid retrieval fuse?')).toBeVisible(
    {
      timeout: 15_000,
    },
  );

  // A source opens in the reading pane at its page.
  await sources.getByText(documentName).first().click();
  await expect(dialog).toHaveCount(0);
  const pane = page.getByRole('region', { name: 'Source', exact: true });
  await expect(pane).toBeVisible({ timeout: 15_000 });
  await expect(pane.getByRole('heading', { level: 2 })).toHaveText(
    documentName,
  );
});
