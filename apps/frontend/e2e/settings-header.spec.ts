import { expect, test } from '@playwright/test';

/**
 * Settings header (issue #227): the active section is a breadcrumb at the top of
 * the content, and Save changes / Reset all stay in view while a long section
 * scrolls.
 */
test('settings breadcrumb names the active section and save stays visible', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(breadcrumb).toBeVisible();
  await expect(breadcrumb).toContainText('Models & providers');

  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(breadcrumb).toContainText('Appearance');

  // Scroll the settings content pane (not the page) to the bottom of the long
  // Appearance section; the header actions are outside that scroller.
  const scrolled = await page.evaluate(() => {
    const section = document.getElementById('settings-appearance');
    let el: HTMLElement | null = section?.parentElement ?? null;
    while (el && getComputedStyle(el).overflowY !== 'auto') {
      el = el.parentElement;
    }
    if (!el) return false;
    el.scrollTop = el.scrollHeight;
    return el.scrollHeight > el.clientHeight;
  });
  expect(scrolled).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Save changes' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset all' })).toBeVisible();

  // Selecting another section updates the breadcrumb and returns to its top.
  await page
    .getByRole('button', { name: 'Tutor & prompts', exact: true })
    .click();
  await expect(breadcrumb).toContainText('Tutor & prompts');
  await expect(breadcrumb).not.toContainText('Appearance');
});
