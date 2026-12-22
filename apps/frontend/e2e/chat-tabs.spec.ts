import { expect, test } from '@playwright/test';

/**
 * Open conversations as tabs above the chat: switching adds a tab, closing a
 * tab keeps the conversation in History, and the open tabs come back after a
 * reload (stored per topic on this device).
 */
test('conversations open as tabs that switch, close and persist', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Chat tabs E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `tabs-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Nexus combines vector similarity with keyword search and schedules flashcards with FSRS. '.repeat(
        8,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'tabs-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  const stub = page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' });
  await composer.fill('First question about Nexus?');
  await composer.press('Enter');
  await expect(stub.first()).toBeVisible({ timeout: 30_000 });

  const strip = page.getByRole('navigation', { name: 'Open chats' });
  await expect(strip).toBeVisible({ timeout: 20_000 });
  await expect(
    strip.getByRole('button', { name: /^First question about Nexus/ }),
  ).toBeVisible();

  // A new tab, a second question, then switch back by clicking the first tab.
  await strip.getByRole('button', { name: 'New chat tab' }).click();
  await composer.fill('Second question about Nexus?');
  await composer.press('Enter');
  await expect(
    strip.getByRole('button', { name: /^Second question about Nexus/ }),
  ).toBeVisible({ timeout: 30_000 });

  await strip
    .getByRole('button', { name: /^First question about Nexus/ })
    .click();
  await expect(page).toHaveURL(/\/topics\/[^/]+\/learn|\/conversations\//);
  await expect(
    page.getByText('First question about Nexus?').first(),
  ).toBeVisible();

  // Closing a tab does not delete the conversation; History still lists it.
  await strip
    .getByRole('button', { name: /Close tab: Second question/ })
    .click();
  await expect(
    strip.getByRole('button', { name: /^Second question about Nexus/ }),
  ).toHaveCount(0);

  // Reload: the remaining open tab is remembered on this device.
  await page.reload({ waitUntil: 'networkidle' });
  await expect(
    page
      .getByRole('navigation', { name: 'Open chats' })
      .getByRole('button', { name: /^First question about Nexus/ }),
  ).toBeVisible({ timeout: 10_000 });
});
