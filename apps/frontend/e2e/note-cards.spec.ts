import { expect, test } from '@playwright/test';

/**
 * Notes are study material too.
 *
 * A note (or a highlight) can be turned into flashcards with one click through
 * the same generator the Decks tab uses; the cards land in the default deck.
 */
test('a note becomes flashcards in one click', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Note cards E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  const noteTitle = `Entropy summary ${Date.now()}`;

  await page.request.post(`${api}/trpc/notes.notes.create`, {
    data: {
      workspaceId: topicId,
      title: noteTitle,
      contentMd:
        'Entropy is a state function. The second law says it never decreases in an isolated system. Free energy decreases for a system in contact with a reservoir.',
      tags: [],
    },
  });

  await page.goto(`/topics/${topicId}/practice`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Notes' }).click();
  const noteRow = page.locator('li').filter({ hasText: noteTitle });
  await expect(noteRow).toBeVisible({ timeout: 15_000 });

  await noteRow
    .getByRole('button', { name: `Make cards from ${noteTitle}` })
    .click();
  await expect(
    page.getByText(/Created \d+ flashcards? in your deck\./),
  ).toBeVisible({ timeout: 30_000 });

  // The cards are in the default deck: the Decks tab shows a deck with cards.
  await page.getByRole('tab', { name: 'Decks' }).click();
  await expect(page.getByText(/\d+ cards? · \d+ due/).first()).toBeVisible({
    timeout: 15_000,
  });
});
