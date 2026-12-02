import { expect, test } from '@playwright/test';

/**
 * Sharing sources between topics.
 *
 * There is no separate "collection" entity: a topic can use another topic's
 * sources, which are then searched with its own without being copied. The topic
 * that owns the documents keeps its members and conversations, and the shared
 * documents are read-only where they are borrowed. Sharing is one level deep,
 * so a borrower cannot lend the same sources onward.
 */

test('a topic borrows another topic’s sources, then gives them back', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const libraryName = `Library E2E ${Date.now()}`;
  const library = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: libraryName },
  });
  const libraryId = (await library.json()).result.data.id;
  const borrower = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Borrower E2E ${Date.now()}` },
  });
  const borrowerId = (await borrower.json()).result.data.id;

  // A source in the library topic, indexed so it is real evidence.
  const uploaded = await page.request.post(`${api}/api/upload`, {
    multipart: {
      workspaceId: libraryId,
      file: {
        name: 'entropy.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Entropy in a closed system never decreases. '.repeat(20),
        ),
      },
    },
  });
  expect(uploaded.ok()).toBeTruthy();

  await page.goto(`/topics/${borrowerId}`, { waitUntil: 'networkidle' });
  const section = page.getByRole('region', { name: 'Shared sources' });
  await expect(section).toBeVisible();
  await expect(section.getByText(/Nothing shared in/)).toBeVisible();

  // The picker offers topics, not a new entity to create.
  await section
    .getByLabel('Topic to share sources from')
    .selectOption({ label: `${libraryName} (1)` });
  await section.getByRole('button', { name: 'Share' }).click();

  await expect(section.getByText(/Library E2E/, { exact: false })).toBeVisible({
    timeout: 15_000,
  });
  await expect(section.getByText('entropy.txt', { exact: false })).toBeVisible({
    timeout: 30_000,
  });

  // Detaching gives the sources back and leaves the topic intact.
  await section
    .getByRole('button', { name: /Stop using sources from/ })
    .click();
  await expect(section.getByText('entropy.txt', { exact: false })).toHaveCount(
    0,
    { timeout: 15_000 },
  );
  await expect(section.getByText(/Nothing shared in/)).toBeVisible();
});

test('a conversation can be tagged, and the tag finds it in the palette', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Tags E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is entropy?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // Tag the open conversation from its header.
  const tagInput = page.getByRole('textbox', { name: 'Add tag' });
  await expect(tagInput).toBeVisible();
  await tagInput.fill('chapter-4');
  await tagInput.press('Enter');
  await expect(page.getByText('#chapter-4').first()).toBeVisible({
    timeout: 15_000,
  });

  // It survives a reload and shows on the history row.
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByText(/chapter-4/).first()).toBeVisible();

  // ⌘K finds the conversation by its tag.
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Search Nexus' });
  await search.fill('chapter-4');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await expect(
    palette
      .getByRole('option')
      .filter({ hasText: /chapter-4/ })
      .first(),
  ).toBeVisible({ timeout: 10_000 });

  // Removing the tag takes it off the conversation. The reload left the topic
  // without an open chat, so reopen it from History first.
  await page.keyboard.press('Escape');
  const history = page.locator('aside').filter({ hasText: 'History' });
  await history
    .getByRole('button')
    .filter({ hasText: /message/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remove tag chapter-4' }).click();
  await expect(page.getByText('#chapter-4')).toHaveCount(0);
});

test('the tag manager renames a tag across conversations and removes it', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Tag manager ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is entropy?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  const tag = `midterm-${Date.now()}`;
  const tagInput = page.getByRole('textbox', { name: 'Add tag' });
  await tagInput.fill(tag);
  await tagInput.press('Enter');
  await expect(page.getByText(`#${tag}`).first()).toBeVisible();

  // The rail's Tags button opens the manager (the shell owns the dialog).
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await expect(dialog).toBeVisible();
  const row = dialog.locator('li').filter({ hasText: tag });
  await expect(row).toBeVisible({ timeout: 10_000 });

  const renamed = `${tag}-renamed`;
  await row.getByRole('button', { name: 'Rename' }).click();
  await dialog.getByLabel(`Rename ${tag}`).fill(renamed);
  await dialog.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(dialog.getByText(`#${renamed}`, { exact: true })).toBeVisible({
    timeout: 10_000,
  });
  // The old value is gone, not merely shadowed by the new one's prefix.
  await expect(dialog.getByText(`#${tag}`, { exact: true })).toHaveCount(0);

  // The conversation header shows the new tag, and the old one is gone.
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText(`#${renamed}`).first()).toBeVisible({
    timeout: 10_000,
  });

  // Removing it from every conversation leaves the chat itself intact.
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  const again = dialog.locator('li').filter({ hasText: renamed });
  await again.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog.getByText(`#${renamed}`, { exact: true })).toHaveCount(
    0,
    { timeout: 10_000 },
  );
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText(`#${renamed}`)).toHaveCount(0);
});
