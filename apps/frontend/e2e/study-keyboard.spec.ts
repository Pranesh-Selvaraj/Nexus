import { expect, test } from '@playwright/test';

/**
 * The practice loop from the keyboard: arrow keys move between the practice
 * tabs, Space reveals a flashcard and 1–4 grades it.
 */
test('practice tabs move with arrows and a review works from the keyboard', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Study keys E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  const deck = (await (
    await page.request.post(`${api}/trpc/study.decks.create`, {
      data: { workspaceId, name: 'Keys deck' },
    })
  ).json()) as { result: { data: { id: string } } };
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId: deck.result.data.id,
      front: 'What is ATP?',
      back: 'The energy currency of the cell.',
    },
  });

  await page.goto(`/topics/${workspaceId}/practice`, {
    waitUntil: 'networkidle',
  });
  await page.getByRole('tab', { name: 'Dashboard' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(
    page.getByRole('tab', { name: 'Review', selected: true }),
  ).toBeVisible();
  await expect(page.getByRole('tabpanel')).toBeVisible();

  await expect(page.getByText('What is ATP?')).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByRole('button', { name: 'End session' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(
    page.getByText('The energy currency of the cell.'),
  ).toBeVisible();
  await page.keyboard.press('3');
  await expect(
    page.getByText(/Session complete — 1 card reviewed/),
  ).toBeVisible({ timeout: 10_000 });
});
