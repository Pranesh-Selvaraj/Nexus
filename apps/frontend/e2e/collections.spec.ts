import { expect, test } from '@playwright/test';

/**
 * Shared collections.
 *
 * A collection is a workspace whose sources a topic can include: attaching it
 * lets the topic retrieve from its chunks without copying them, and detaching
 * removes the access again. Documents stay owned by the collection, so they are
 * read-only in the topic.
 */

test('a shared collection can be attached to a topic and its sources used', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Collections E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  const section = page.getByRole('region', { name: 'Shared collections' });
  await expect(section).toBeVisible();
  await expect(section.getByText(/No shared collections/)).toBeVisible();

  // Create a collection from the rail; it is attached in the same action.
  await section.getByRole('button', { name: 'Attach' }).click();
  const collectionName = `Shared ${Date.now()}`;
  await section.getByLabel('New collection name').fill(collectionName);
  await section.getByRole('button', { name: 'Create', exact: true }).click();

  await expect(section.getByText(collectionName)).toBeVisible({
    timeout: 15_000,
  });

  // Upload a source into the collection (the rail's dropzone targets the topic,
  // so this goes through the API — a collection is a workspace).
  const collection = (await (
    await page.request.get(
      `${api}/trpc/collection.list?input=${encodeURIComponent(JSON.stringify({ topicId }))}`,
    )
  ).json()) as { result: { data: Array<{ id: string; name: string }> } };
  const collectionId = collection.result.data.find(
    (item) => item.name === collectionName,
  )?.id;
  expect(collectionId).toBeTruthy();

  const uploaded = await page.request.post(`${api}/api/upload`, {
    multipart: {
      workspaceId: collectionId!,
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

  // The collection's source becomes visible in the topic's rail, read-only.
  // The upload happened through the API, so reload to refetch the rail.
  await page.reload({ waitUntil: 'networkidle' });
  const reloaded = page.getByRole('region', { name: 'Shared collections' });
  await expect(reloaded.getByText('entropy.txt', { exact: false })).toBeVisible(
    { timeout: 30_000 },
  );

  // Detaching removes it again.
  await reloaded
    .getByRole('button', { name: `Detach collection ${collectionName}` })
    .click();
  await expect(
    reloaded.getByRole('button', {
      name: `Detach collection ${collectionName}`,
    }),
  ).toHaveCount(0);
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

test('the collections gallery creates, fills, renames and deletes a collection', async ({
  page,
}) => {
  const name = `Gallery ${Date.now()}`;
  await page.goto('/collections', { waitUntil: 'networkidle' });

  const gallery = page.getByRole('list', { name: 'Collections' });
  await page.getByLabel('New collection name').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(
    gallery.getByRole('button', { name: new RegExp(name) }),
  ).toBeVisible({ timeout: 15_000 });

  // A collection is a workspace, so the page reuses the topic's own uploader.
  const panel = page.getByRole('region', { name: 'Collection' });
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: 'gallery-source.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A shared source lives in the collection. '.repeat(20)),
  });
  await expect(panel.getByText('gallery-source.txt')).toBeVisible({
    timeout: 30_000,
  });

  // Rename through the panel; the list follows.
  await panel.getByRole('button', { name: 'Rename' }).click();
  const renamed = `${name} renamed`;
  await panel.getByLabel('Collection name').fill(renamed);
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(
    gallery.getByRole('button', { name: new RegExp(renamed) }),
  ).toBeVisible({ timeout: 15_000 });

  // Delete it: the gallery empties for that row.
  page.once('dialog', (dialog) => void dialog.accept());
  await panel.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(
    gallery.getByRole('button', { name: new RegExp(renamed) }),
  ).toHaveCount(0, { timeout: 15_000 });
});
