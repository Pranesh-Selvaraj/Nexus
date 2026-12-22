import { expect, test } from '@playwright/test';

test('sidebar search opens the command palette', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await sidebar.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Search Nexus' }),
  ).toBeVisible();
});
