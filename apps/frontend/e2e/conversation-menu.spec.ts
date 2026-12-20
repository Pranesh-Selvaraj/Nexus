import { expect, test } from '@playwright/test';

/**
 * Conversation actions where conversations are listed.
 *
 * The same menu on the rail's recent chats and inside a topic's History: rename,
 * archive (restore from the Archived section) and delete. A right-click opens it
 * too, the same way the topic rows behave.
 */
test('a conversation can be renamed, archived and deleted from its menu', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Chat menu E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is entropy?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // History row → ⋯ → Rename.
  // The rail is an aside too, and a topic named "... History ..." would make
  // `hasText: 'History'` match both; anchor on the exact heading text.
  const history = page
    .locator('aside')
    .filter({ has: page.getByText('History', { exact: true }) });
  // Anchored: the row button starts with the title, while the actions button is
  // "Actions for <title>" and would match a loose regex too.
  const rowButton = (name: string) =>
    history.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  const row = rowButton('What is entropy\\?');
  await row.hover();
  await history
    .getByRole('button', { name: 'Actions for What is entropy?' })
    .click();
  const menu = page.getByRole('menu', { name: 'Actions for What is entropy?' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Rename…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename conversation' });
  await dialog.getByLabel('Conversation title').fill('Entropy notes');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(rowButton('Entropy notes')).toBeVisible({ timeout: 15_000 });

  // Export as Markdown downloads the transcript with its title.
  await history
    .getByRole('button', { name: 'Actions for Entropy notes' })
    .click();
  const exportMenu = page.getByRole('menu', {
    name: 'Actions for Entropy notes',
  });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10_000 }),
    exportMenu.getByRole('menuitem', { name: 'Export as Markdown' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Entropy notes.md');
  const exported = await download.path();
  const text = exported
    ? (await import('node:fs/promises')).readFile(exported, 'utf8')
    : Promise.resolve('');
  expect(await text).toContain('# Entropy notes');
  expect(await text).toContain('What is entropy?');

  // Right-click the row → Archive: it moves to the Archived section.
  await rowButton('Entropy notes').click({ button: 'right' });
  const again = page.getByRole('menu', { name: 'Actions for Entropy notes' });
  await expect(again).toBeVisible();
  await again.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(rowButton('Entropy notes')).toHaveCount(0, { timeout: 15_000 });
  // The Archived section renders open, so the row is there without a click.
  await expect(history.getByText(/Archived \(1\)/)).toBeVisible();
  await expect(history.getByText('Entropy notes')).toBeVisible();

  // Restore from the archived row's menu, then delete it for good.
  await history
    .getByRole('button', { name: 'Actions for Entropy notes' })
    .click();
  await page
    .getByRole('menu', { name: 'Actions for Entropy notes' })
    .getByRole('menuitem', { name: 'Restore from archive' })
    .click();
  await expect(rowButton('Entropy notes')).toBeVisible({ timeout: 15_000 });

  await rowButton('Entropy notes').hover();
  await history
    .getByRole('button', { name: 'Actions for Entropy notes' })
    .first()
    .click();
  await page
    .getByRole('menu', { name: 'Actions for Entropy notes' })
    .getByRole('menuitem', { name: 'Delete…' })
    .click();
  await page
    .getByRole('dialog', { name: 'Delete conversation' })
    .getByRole('button', { name: 'Delete conversation' })
    .click();
  await expect(history.getByText('Entropy notes')).toHaveCount(0, {
    timeout: 15_000,
  });
});
