import { expect, test } from '@playwright/test';

/**
 * Personal folders in the rail (issue #137).
 *
 * Mutations go through the API here (the smoke suite covers the endpoints, and
 * the visual harness captures the menus). What this spec pins is the *rail*:
 * a filed topic renders inside its folder, the fold is remembered across a
 * reload, and deleting a folder leaves its topics in place.
 */
test('folders: the rail groups topics, remembers a fold, and survives a delete', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const topicName = `Folders E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: topicName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  const folderName = `Learning ${Date.now()}`;
  const folder = (await (
    await page.request.post(`${api}/trpc/folders.create`, {
      data: { name: folderName },
    })
  ).json()) as { result: { data: { id: string } } };
  const folderId = folder.result.data.id;

  await page.goto('/', { waitUntil: 'networkidle' });

  // Unfiled first: the topic sits in the plain list.
  await expect(
    page.getByRole('button', { name: `Organise ${topicName}` }),
  ).toBeVisible();

  // File it, then reload: the rail renders it inside the folder.
  await page.request.post(`${api}/trpc/folders.assign`, {
    data: { workspaceId, folderId },
  });
  await page.reload({ waitUntil: 'networkidle' });

  const folderHeader = page.getByRole('button', {
    name: `Folder ${folderName}`,
  });
  await expect(folderHeader).toBeVisible();
  await expect(folderHeader).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.getByRole('button', { name: `Organise ${topicName}` }),
  ).toBeVisible();

  // --- the fold is remembered --------------------------------------------
  await folderHeader.click();
  await expect(folderHeader).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.getByRole('button', { name: `Organise ${topicName}` }),
  ).toHaveCount(0);

  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: `Folder ${folderName}` }),
  ).toHaveAttribute('aria-expanded', 'false');

  // --- deleting the folder keeps the topic -------------------------------
  await page.request.post(`${api}/trpc/folders.delete`, {
    data: { folderId },
  });
  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: `Folder ${folderName}` }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: `Organise ${topicName}` }),
  ).toBeVisible();
});
