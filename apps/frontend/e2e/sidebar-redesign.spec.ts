import { expect, test } from '@playwright/test';

test('sidebar: Nexus brand and quiet navigation rows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar).toBeVisible();

  // The Nexus mark + name sit at the top and return Home when clicked.
  await expect(
    sidebar.getByRole('button', { name: 'Nexus', exact: true }),
  ).toBeVisible();
  await expect(sidebar).toContainText('Nexus');

  // Quick actions and destinations, top utility row, lists and account row.
  const quick = await sidebar.locator('button').allInnerTexts();
  const labels = quick.map((label) => label.trim()).filter(Boolean);
  expect(labels.slice(0, 7)).toEqual([
    'Nexus',
    'New topic',
    'Search',
    'Home',
    'Topics',
    'Notes',
    'Calendar',
  ]);
  await expect(
    sidebar.getByRole('button', { name: 'Notifications' }),
  ).toBeVisible();
  await expect(
    sidebar.getByRole('button', { name: 'Collapse sidebar' }),
  ).toBeVisible();
  await expect(sidebar.getByText('Chats', { exact: true })).toBeVisible();
  await expect(sidebar.getByText('Local User', { exact: true })).toBeVisible();

  // Its own New topic and Search controls still work.
  await sidebar.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Search Nexus' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // Collapsing keeps the same icon order without labels.
  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(
    sidebar.getByRole('button', { name: 'Expand sidebar' }),
  ).toBeVisible();
  await expect
    .poll(async () => (await sidebar.boundingBox())?.width ?? 999)
    .toBeLessThanOrEqual(60);
  // The mark remains as the Home affordance on the compact rail.
  await expect(
    sidebar.getByRole('button', { name: 'Nexus', exact: true }),
  ).toBeVisible();
});
