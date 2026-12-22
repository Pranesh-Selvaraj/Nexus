import { expect, test } from '@playwright/test';

/**
 * Internationalisation and RTL (issue #105, ADR 0010).
 *
 * No non-English language ships with Nexus: a locale is a user-supplied pack in
 * `/locales`. The suite therefore installs one through route interception — the
 * same contract a real pack uses (`index.json` manifest + `<code>.json` messages)
 * — and asserts the whole chain: the switcher appears only when a pack exists,
 * switching flips `<html lang dir>`, the choice survives a reload, and English
 * returns cleanly.
 */
const MANIFEST = [{ code: 'ar', name: 'العربية', dir: 'rtl' }];
const PACK = {
  nav: { home: 'الرئيسية', topics: 'المواضيع', settings: 'الإعدادات' },
  common: { language: 'اللغة', close: 'إغلاق' },
};

async function installPack(page: import('@playwright/test').Page) {
  await page.route('**/locales/index.json', (route) =>
    route.fulfill({ json: MANIFEST }),
  );
  await page.route('**/locales/ar.json', (route) =>
    route.fulfill({ json: PACK }),
  );
}

test('i18n: an installed pack switches the document to RTL and survives a reload', async ({
  page,
}) => {
  await installPack(page);
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  // The language switcher is in the Appearance section.
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();

  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

  // Settings is a standalone page with no app rail; open Home to see the
  // translated shell. Keys the pack does not carry fall back to English, which
  // is why the assertion is on a packed key.
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: 'الرئيسية', exact: false }),
  ).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(
    page.getByRole('button', { name: 'الرئيسية', exact: false }),
  ).toBeVisible();

  // Switching back restores the LTR layout and English labels. A reload resets
  // the section to Models & providers, so Appearance has to be picked again.
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: 'Home', exact: true }),
  ).toBeVisible();
});

test('i18n: without a pack there is no switcher and no RTL', async ({
  page,
}) => {
  // No interception: the instance ships English only, so `index.json` is absent.
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('button', { name: 'العربية' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'English' })).toHaveCount(0);
});
