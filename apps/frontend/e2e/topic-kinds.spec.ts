import { expect, test } from '@playwright/test';

/**
 * Topic kinds (issue #150): the kind chosen at creation decides which modes
 * exist. A language topic has Voice and Language; a technology topic has only
 * Learn and Practice, because pronunciation drills for a Python course are noise.
 */
test('topic kinds: the picker decides which modes a topic has', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const language = `Kind language ${Date.now()}`;
  const technology = `Kind tech ${Date.now()}`;
  for (const [name, kind] of [
    [language, 'language'],
    [technology, 'technology'],
  ] as const) {
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name, kind },
    });
  }

  const listed = (await (
    await page.request.get(`${api}/trpc/workspace.list`)
  ).json()) as { result: { data: Array<{ id: string; name: string }> } };
  const idOf = (name: string) =>
    listed.result.data.find((topic) => topic.name === name)?.id ?? '';

  // --- a language topic keeps the whole mode set ---------------------------
  await page.goto(`/topics/${idOf(language)}`, { waitUntil: 'networkidle' });
  for (const mode of ['Learn', 'Practice', 'Voice', 'Language']) {
    await expect(
      page.getByRole('radio', { name: mode, exact: true }),
    ).toBeVisible();
  }

  // --- a technology topic does not ----------------------------------------
  await page.goto(`/topics/${idOf(technology)}`, { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('radio', { name: 'Learn', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('radio', { name: 'Practice', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('radio', { name: 'Voice', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('radio', { name: 'Language', exact: true }),
  ).toHaveCount(0);

  // The API refuses the feature even when the UI never offers it.
  const refused = await page.request.get(
    `${api}/trpc/language.vocabulary.list?input=${encodeURIComponent(
      JSON.stringify({ workspaceId: idOf(technology) }),
    )}`,
  );
  expect(refused.status()).toBe(403);
});

test('topic kinds: the creation form asks for a category', async ({ page }) => {
  await page.goto('/topics', { waitUntil: 'networkidle' });
  await page
    .getByRole('main')
    .getByRole('button', { name: 'New topic' })
    .click();
  await expect(page.getByText('What kind of topic is this?')).toBeVisible();

  await page.getByRole('button', { name: 'Language', exact: true }).click();
  await expect(
    page.getByText('Vocabulary, dictation, pronunciation and CEFR progress'),
  ).toBeVisible();
});
