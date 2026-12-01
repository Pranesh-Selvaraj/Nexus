import { expect, test } from '@playwright/test';

/**
 * A provider key must be settable from Settings, not only from the environment.
 *
 * The regression this pins: the secret row rendered only a "Change" button when
 * a value already existed, so an unset key showed "unset" with no control at all
 * and the only way to configure a provider was to edit `.env` and restart.
 */
test('settings: an unset API key can be set, saved and is masked afterwards', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });

  const setButton = page
    .getByRole('button', { name: 'Set', exact: true })
    .first();
  await expect(setButton).toBeVisible();
  await setButton.click();

  const input = page.locator('input[type="password"]').first();
  await expect(input).toBeVisible();
  await input.fill('sk-e2e-test-key-1234567890');

  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Settings saved/)).toBeVisible({
    timeout: 10_000,
  });

  // After a reload the row shows a masked preview and the action becomes Change.
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByText('sk-…7890')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Change', exact: true }).first(),
  ).toBeVisible();
});
