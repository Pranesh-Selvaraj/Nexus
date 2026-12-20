import { expect, test } from '@playwright/test';

/**
 * The deck's card browser: cards can be read, edited, suspended and deleted
 * without deleting the whole deck. `study.cards.update` existed before this
 * but nothing called it.
 */
test('a deck lists its cards, and a card can be edited, suspended and deleted', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Deck cards E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  const deck = (await (
    await page.request.post(`${api}/trpc/study.decks.create`, {
      data: { workspaceId, name: 'Card browser deck' },
    })
  ).json()) as { result: { data: { id: string } } };
  const deckId = deck.result.data.id;
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId,
      front: 'What is entropy?',
      back: 'A measure of microstates.',
    },
  });

  await page.goto(`/topics/${workspaceId}/practice/decks`, {
    waitUntil: 'networkidle',
  });
  await page.getByRole('button', { name: /^Card browser deck/ }).click();
  await expect(page.getByText('What is entropy?')).toBeVisible({
    timeout: 10_000,
  });

  await page
    .getByRole('button', { name: 'Edit card: What is entropy?' })
    .click();
  await page.getByLabel('Front').fill('What is entropy (edited)?');
  await page.getByLabel('Back').fill('A measure of accessible microstates.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('What is entropy (edited)?')).toBeVisible({
    timeout: 10_000,
  });

  await page
    .getByRole('button', { name: 'Suspend card: What is entropy (edited)?' })
    .click();
  await expect(page.getByText('suspended', { exact: true })).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByRole('button', {
      name: 'Unsuspend card: What is entropy (edited)?',
    }),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Delete card: What is entropy (edited)?' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Delete card' });
  await dialog.getByRole('button', { name: 'Delete card' }).click();
  await expect(page.getByText('No cards in this deck yet.')).toBeVisible({
    timeout: 10_000,
  });
});
