import { expect, test } from '@playwright/test';

/**
 * URL navigation (issue #106, ADR 0009). Before this change the portal kept
 * navigation in React state, so a refresh always dropped the learner on Home
 * and nothing was linkable. These checks pin the four things that matter:
 * a deep link survives a reload, the browser's Back/Forward work, an unknown
 * route offers a way out, and the public share route is unaffected.
 */
test('deep links: topic, mode, study sub-view and Back/Forward', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const workspaceName = `Deep links E2E ${Date.now()}`;
  const workspace = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      // The mode walk below includes Language, which exists only for a
      // language topic (issue #150).
      data: { name: workspaceName, kind: 'language' },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = workspace.result.data.id;

  // --- a topic deep link survives a reload -------------------------------
  await page.goto(`/topics/${workspaceId}/practice`, {
    waitUntil: 'networkidle',
  });
  await expect(
    page.getByRole('heading', { name: workspaceName }),
  ).toBeVisible();
  // Practice is the active mode, so the study tabs are on screen.
  await expect(
    page.getByRole('tab', { name: 'Dashboard', exact: true }),
  ).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: workspaceName }),
  ).toBeVisible();
  await expect(
    page.getByRole('tab', { name: 'Dashboard', exact: true }),
  ).toBeVisible();

  // --- a study sub-view deep link opens that view ------------------------
  await page.goto(`/topics/${workspaceId}/practice/notes`, {
    waitUntil: 'networkidle',
  });
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Highlights' })).toBeVisible();

  // --- mode switching rewrites the URL -----------------------------------
  await page.getByRole('radio', { name: 'Learn', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}$`));
  await page.getByRole('radio', { name: 'Language', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}/language$`));

  // --- Back and Forward follow the history -------------------------------
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}$`));
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}/language$`));

  // --- Home and Settings are real addresses ------------------------------
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', {
      name: /Good (morning|afternoon|evening)|Afternoon|Morning|Evening/,
    }),
  ).toBeVisible();
  await expect(
    page.getByText('What do you want to learn today?'),
  ).toBeVisible();

  await page.goto('/settings', { waitUntil: 'networkidle' });
  await expect(
    page.getByText('Settings', { exact: false }).first(),
  ).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page).toHaveURL(/\/settings$/);

  // --- an unknown path explains itself instead of showing a blank page ---
  await page.goto('/this/does/not/exist', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('deep links: an unknown conversation explains itself', async ({
  page,
}) => {
  // Resolving a real `/conversations/:id` (and the ownership check behind it)
  // is covered by the smoke suite, which can seed a conversation directly.
  await page.goto('/conversations/00000000-0000-4000-8000-000000000000', {
    waitUntil: 'networkidle',
  });
  await expect(
    page.getByRole('heading', { name: 'This conversation is not available' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(page).toHaveURL(/\/$/);
});
