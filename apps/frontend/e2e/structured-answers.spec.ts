import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Structured answers: a model that returns cards or quiz questions gets
 * controls, not a JSON code block — cards flip and can be added to a deck,
 * quiz options are checked immediately (without touching the study schedule).
 */

function apiBase(): string {
  return `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
}

async function topicWithSource(page: Page, name: string): Promise<string> {
  const created = await page.request.post(
    `${apiBase()}/trpc/workspace.create`,
    {
      data: { name },
    },
  );
  const topicId = (await created.json()).result.data.id;
  // A deck, so the card widget can offer "Add to deck".
  await page.request.post(`${apiBase()}/trpc/study.decks.create`, {
    data: { workspaceId: topicId, name: 'Widget deck' },
  });
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `structured-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vectors and keywords. '.repeat(20),
    ),
  });
  await page
    .locator('li', { hasText: 'structured-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });
  return topicId;
}

test('flashcards render as flippable cards that can be added to a deck', async ({
  page,
}) => {
  await topicWithSource(page, `Cards widget ${Date.now()}`);
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('Make flashcards from this');
  await composer.press('Enter');

  const widget = page.getByRole('region', { name: '2 flashcards' });
  await expect(widget).toBeVisible({ timeout: 30_000 });
  const first = widget.getByRole('button', {
    name: /What does hybrid retrieval fuse\?/,
  });
  await expect(first).toContainText('Reveal');
  await first.click();
  await expect(first).toContainText('Vector similarity and keyword search.');

  await widget.getByRole('button', { name: 'Add to deck' }).click();
  await expect(widget.getByRole('button', { name: 'Added' })).toBeVisible({
    timeout: 15_000,
  });
});

test('quiz questions render as options with immediate feedback', async ({
  page,
}) => {
  await topicWithSource(page, `Quiz widget ${Date.now()}`);
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('Quiz me on this');
  await composer.press('Enter');

  const widget = page.getByRole('region', { name: '1 quiz questions' });
  await expect(widget).toBeVisible({ timeout: 30_000 });
  const wrong = widget.getByRole('button', { name: 'Images and audio' });
  await wrong.click();
  await expect(widget.getByRole('status')).toContainText(/Not quite/);
  await expect(
    widget.getByRole('button', {
      name: 'Vector similarity and keyword search',
    }),
  ).toHaveClass(/emerald/);
});

test('a diff answer distinguishes added and removed lines', async ({
  page,
}) => {
  await topicWithSource(page, `Diff widget ${Date.now()}`);
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('Show me a diff of the change');
  await composer.press('Enter');

  const log = page.getByRole('log');
  await expect(log.getByText(/2 added · 1 removed/)).toBeVisible({
    timeout: 30_000,
  });
  // The removed line is readable as text, not as a single grey block.
  await expect(log.getByText('return fused.slice(0, k);')).toBeVisible();
  await expect(
    log.getByText('const ordered = fused.sort(byScore);'),
  ).toBeVisible();
});

test('a comparison asks two models the same grounded question', async ({
  page,
}) => {
  await topicWithSource(page, `Compare E2E ${Date.now()}`);

  await page.getByRole('button', { name: 'Compare models' }).click();
  const picker = page.getByRole('listbox', { name: 'Models to compare' });
  await picker
    .getByRole('option', { name: 'stub-chat-model', exact: true })
    .click();
  await picker
    .getByRole('option', { name: 'stub-chat-model-b', exact: true })
    .click();
  await page.getByRole('button', { name: 'Compare models' }).click();

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');

  const comparison = page.getByRole('region', { name: 'Model comparison' });
  await expect(comparison).toBeVisible({ timeout: 30_000 });
  await expect(
    comparison.getByRole('article', {
      name: 'Answer from stub-chat-model',
      exact: true,
    }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    comparison.getByRole('article', {
      name: 'Answer from stub-chat-model-b',
      exact: true,
    }),
  ).toBeVisible();
  // Both columns were given the same evidence.
  await expect(comparison.getByText(/shared source/)).toBeVisible();

  // Nothing was stored: the transcript has no answer yet.
  await expect(
    page.getByRole('log').getByText(/Stub answer: Nexus/),
  ).toHaveCount(0);

  // Keeping one answer asks through the normal path, so it becomes a turn.
  await comparison
    .getByRole('article', { name: 'Answer from stub-chat-model-b' })
    .getByRole('button', { name: 'Keep this answer' })
    .click();
  await expect(
    page
      .getByRole('log')
      .getByText(/Stub answer: Nexus/)
      .first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(comparison).toHaveCount(0);
});
