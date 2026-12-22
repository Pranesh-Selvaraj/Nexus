import { expect, test } from '@playwright/test';

/**
 * Settings → Personalization: tutor memories are added, survive a reload
 * (stored server-side for the account) and are forgotten after confirmation.
 */
test('settings: tutor memories can be added, persist and be forgotten', async ({
  page,
}) => {
  const memoryText = `I am preparing for the Goethe B1 exam in June (${Date.now()}).`;
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page
    .locator('aside')
    .getByRole('button', { name: 'Personalization', exact: true })
    .click();

  const input = page.getByLabel('What should Nexus remember?');
  await expect(input).toBeVisible();
  await input.fill(memoryText);
  await page.getByRole('button', { name: 'Add memory' }).click();
  await expect(page.getByText('Memory saved')).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText(memoryText)).toBeVisible();

  // Reload: the memory is stored on the account, not in local state.
  await page.reload({ waitUntil: 'networkidle' });
  await page
    .locator('aside')
    .getByRole('button', { name: 'Personalization', exact: true })
    .click();
  await expect(page.getByText(memoryText)).toBeVisible({ timeout: 10_000 });

  // Forget asks first, then the row disappears and the list is empty again.
  await page
    .getByRole('button', { name: new RegExp(`Forget memory: I am preparing`) })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Forget memory' });
  await dialog.getByRole('button', { name: 'Forget' }).click();
  await expect(page.getByText(memoryText)).toHaveCount(0, {
    timeout: 10_000,
  });
  await expect(page.getByText('No memories yet.')).toBeVisible();
});
