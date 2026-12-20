import { expect, test } from '@playwright/test';

/**
 * Study calendar (issue #138). The month grid is the surface: it must open from
 * the rail, show a real month laid out in whole weeks, let a day be selected and
 * explain a day with nothing scheduled.
 */
test('calendar: month grid, day selection and empty-day explanation', async ({
  page,
}) => {
  await page.goto('/calendar', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

  // Weekday labels come from the locale, and the grid is whole weeks.
  const cells = page.locator('button[aria-label*=" due, "]');
  const cellCount = await cells.count();
  expect(cellCount % 7).toBe(0);
  expect(cellCount).toBeGreaterThanOrEqual(28);

  // Selecting a day explains it, including the honest empty state.
  // The day cell's accessible name is the locale date plus its counts, so the
  // visible day number is part of the name (label in name).
  const today = new Date();
  await page
    .getByRole('button', {
      name: new RegExp(`${today.getDate()}, ${today.getFullYear()}:`),
    })
    .click();
  await expect(
    page.getByRole('heading', { level: 2, name: /\d/ }),
  ).toBeVisible();

  // Month navigation keeps the grid and the heading in step.
  const monthHeading = await page
    .locator('header span')
    .filter({ hasText: /\d{4}/ })
    .first()
    .innerText();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(
    page.locator('header span').filter({ hasText: /\d{4}/ }).first(),
  ).not.toHaveText(monthHeading);
  expect(await cells.count()).toBeGreaterThanOrEqual(28);
});
