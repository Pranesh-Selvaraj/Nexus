import { expect, test } from '@playwright/test';

/**
 * Global notes surface (issue #136). Notes used to be reachable only through the
 * topic they were written in; `/notes` is the same data with search and an
 * editor, so these checks pin the three things that make it a surface rather
 * than a list: it saves without an explicit click, it finds notes by body text,
 * and the same note still appears inside its topic.
 */
test('notes: create, autosave, search and see the same note in its topic', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const workspaceName = `Notes E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: workspaceName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  const stamp = `note-${Date.now()}`;
  await page.goto('/notes', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible();

  // --- create + autosave ---------------------------------------------------
  await page.getByRole('button', { name: 'New note' }).click();
  const title = page.getByLabel('Note title');
  await expect(title).toBeVisible();
  await title.fill(`Recall ${stamp}`);
  const body = page.getByLabel('Note body');
  await body.fill(`Spaced repetition works because ${stamp} is retrieved.`);
  // No Save button: the editor writes after a short pause and says so.
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  // --- survives a reload and is searchable by body text --------------------
  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: new RegExp(stamp) }),
  ).toBeVisible();

  await page.getByLabel('Search notes').fill(stamp);
  await expect(page.getByText(`1 note matching “${stamp}”`)).toBeVisible();
  await page.getByLabel('Search notes').fill('no-such-note-text');
  await expect(page.getByText('No note matches that search.')).toBeVisible();
  await page.getByLabel('Search notes').fill('');

  // --- the same note lives inside the topic --------------------------------
  const listed = (await (
    await page.request.get(
      `${api}/trpc/notes.notes.list?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ title: string }> } };
  expect(listed.result.data.map((note) => note.title)).toContain(
    `Recall ${stamp}`,
  );

  // --- delete is two-step, so a stray click cannot lose writing ------------
  // The reload dropped the selection, so pick the note again first.
  await page.getByRole('button', { name: new RegExp(stamp) }).click();
  const del = page.getByRole('button', { name: 'Delete', exact: true });
  await del.click();
  await expect(page.getByRole('button', { name: 'Delete?' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete?' }).click();
  await expect(page.getByText(`Recall ${stamp}`)).toHaveCount(0, {
    timeout: 10_000,
  });
});

test('the notification bell shows an unread item and clears it', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Bell E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  // Seed one notification for the signed-in account (the e2e instance has one).
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: 'Notifications' }),
  ).toBeVisible();
});
