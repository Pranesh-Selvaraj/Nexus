import { expect, test } from '@playwright/test';

/**
 * Notification digests.
 *
 * The e2e instance has no SMTP, which is the interesting case: the preference
 * must still be storable and must survive a reload, and "send one now" must say
 * mail is unavailable rather than claiming a delivery that never happened.
 */
test('the digest preference is stored and mail is reported honestly', async ({
  page,
}) => {
  // Settings opens on Models & providers. The digest card lives in the
  // Notifications section of the settings rail — not the sidebar bell, which
  // has the same name.
  const notificationsSection = () =>
    page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('button', { name: /^Notifications/ });
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await notificationsSection().click();

  const frequency = page.getByLabel('Digest frequency');
  await expect(frequency).toBeVisible({ timeout: 15_000 });
  await expect(frequency).toHaveValue('off');
  await expect(page.getByText(/no mail server configured/)).toBeVisible();

  await frequency.selectOption('daily');
  await expect(frequency).toHaveValue('daily');

  // It is a server preference, not a browser one: reload proves it persisted.
  // A reload resets the section, so pick it again.
  await page.reload({ waitUntil: 'networkidle' });
  await notificationsSection().click();
  await expect(page.getByLabel('Digest frequency')).toHaveValue('daily', {
    timeout: 15_000,
  });

  await page.getByRole('button', { name: 'Send one now' }).click();
  await expect(
    page.getByText(/Mail is not configured on this instance/),
  ).toBeVisible({ timeout: 15_000 });

  // Put it back, so other tests see the default.
  await page.getByLabel('Digest frequency').selectOption('off');
  await expect(page.getByLabel('Digest frequency')).toHaveValue('off');
});
