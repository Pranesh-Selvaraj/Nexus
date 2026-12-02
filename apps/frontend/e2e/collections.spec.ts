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
