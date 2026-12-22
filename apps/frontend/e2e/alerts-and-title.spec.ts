import { expect, test } from '@playwright/test';

/**
 * Two small per-device conveniences: the browser tab names what is open, and
 * answer alerts are off by default and remembered when switched on.
 */
test('the browser tab names the open view and falls back to the page', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Tab title E2E ${Date.now()}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name },
  });
  const workspaceId = (await created.json()).result.data.id;

  await page.goto('/topics', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/^Topics · /);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(new RegExp(`^${name} · `));
  await page.goto('/notes', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/^Notes · /);
});

test('answer alert switches live in Appearance, are off by default and persist', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page
    .locator('aside')
    .getByRole('button', { name: 'Appearance', exact: true })
    .click();

  const sound = page.getByRole('switch', {
    name: 'Sound when an answer finishes',
  });
  const browser = page.getByRole('switch', {
    name: 'Browser notification when an answer finishes',
  });
  await expect(sound).toBeVisible();
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  await expect(browser).toBeVisible();
  await expect(browser).toHaveAttribute('aria-checked', 'false');

  // The sound switch turns on and survives a reload: it is a device setting.
  await sound.click();
  await expect(sound).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Play preview' }).click();

  await page.reload({ waitUntil: 'networkidle' });
  await page
    .locator('aside')
    .getByRole('button', { name: 'Appearance', exact: true })
    .click();
  await expect(sound).toHaveAttribute('aria-checked', 'true');
  await expect(browser).toHaveAttribute('aria-checked', 'false');
});
