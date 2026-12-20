import { expect, test, type Page } from '@playwright/test';

/**
 * The topic context menu.
 *
 * A topic is the only container in Nexus, so rename, members, export and delete
 * have to be reachable from the list without opening it first — the way list rows
 * are expected to behave. Both entry points are covered: the `…` button and a
 * right-click on the row.
 */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function railOf(page: Page) {
  return page.locator('aside').filter({ hasText: 'Your topics' });
}

async function topicRow(page: Page, name: string) {
  const rail = railOf(page);
  // Anchored: "Topic 1" is a prefix of "Topic 1 renamed", and matching loosely
  // would make the "old name is gone" assertion pass or fail by accident.
  return rail
    .getByRole('button', { name: new RegExp(`^${escapeRegExp(name)}(\\s|$)`) })
    .first();
}

test('a topic can be renamed and deleted from the rail', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Menu E2E ${Date.now()}`;
  await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name },
  });

  await page.goto('/topics', { waitUntil: 'networkidle' });
  await expect(await topicRow(page, name)).toBeVisible({ timeout: 15_000 });

  // The `…` button is hover/focus only; it is still a real, labelled button.
  await (await topicRow(page, name)).hover();
  // The gallery card has an identically labelled button, so scope to the rail.
  await railOf(page)
    .getByRole('button', { name: `Actions for ${name}`, exact: true })
    .click();
  const menu = page.getByRole('menu', { name: `Actions for ${name}` });
  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Members & sharing' }),
  ).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Export as archive' }),
  ).toBeVisible();

  // Rename through the menu.
  await menu.getByRole('menuitem', { name: 'Rename…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename topic' });
  await expect(dialog).toBeVisible();
  const renamed = `${name} renamed`;
  await dialog.getByLabel('Topic name').fill(renamed);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(await topicRow(page, renamed)).toBeVisible({ timeout: 15_000 });
  // Exact text: "old name" is a prefix of "old name renamed".
  await expect(
    page.locator('aside').filter({ hasText: 'Your topics' }).getByText(name, {
      exact: true,
    }),
  ).toHaveCount(0);

  // Right-click also opens the menu, which is the other way people expect.
  await (await topicRow(page, renamed)).click({ button: 'right' });
  const menuAgain = page.getByRole('menu', { name: `Actions for ${renamed}` });
  await expect(menuAgain).toBeVisible();

  await menuAgain.getByRole('menuitem', { name: 'Delete topic…' }).click();
  // The confirmation is an in-app dialog now, not window.confirm.
  const confirmDelete = page.getByRole('dialog', { name: 'Delete topic' });
  await expect(confirmDelete).toContainText(renamed);
  await confirmDelete.getByRole('button', { name: 'Delete topic' }).click();
  await expect(await topicRow(page, renamed)).toHaveCount(0, {
    timeout: 15_000,
  });
});

test('deleting the open topic leaves its URL', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Menu open ${Date.now()}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name },
  });
  const id = (await created.json()).result.data.id;

  await page.goto(`/topics/${id}`, { waitUntil: 'networkidle' });
  await (await topicRow(page, name)).hover();
  await railOf(page)
    .getByRole('button', { name: `Actions for ${name}`, exact: true })
    .click();
  await page
    .getByRole('menu', { name: `Actions for ${name}` })
    .getByRole('menuitem', { name: 'Delete topic…' })
    .click();
  await page
    .getByRole('dialog', { name: 'Delete topic' })
    .getByRole('button', { name: 'Delete topic' })
    .click();

  // Staying on the deleted topic would show a 404 for something just removed.
  await expect(page).toHaveURL(/\/topics$/, { timeout: 15_000 });
});

test('the topics gallery offers the same actions on each card', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Card menu ${Date.now()}`;
  await page.request.post(`${api}/trpc/workspace.create`, { data: { name } });

  await page.goto('/topics', { waitUntil: 'networkidle' });
  const card = page.locator('article').filter({ hasText: name }).first();
  await expect(card).toBeVisible({ timeout: 15_000 });

  // Right-clicking the card opens the same menu as the `…` button.
  await card.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: `Actions for ${name}` });
  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Delete topic…' }),
  ).toBeVisible();

  await menu.getByRole('menuitem', { name: 'Delete topic…' }).click();
  await page
    .getByRole('dialog', { name: 'Delete topic' })
    .getByRole('button', { name: 'Delete topic' })
    .click();
  await expect(card).toHaveCount(0, { timeout: 15_000 });
});
