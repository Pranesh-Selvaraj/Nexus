import { expect, test } from '@playwright/test';

/**
 * Practise only the questions a quiz got wrong.
 *
 * The retry is a real quiz of its own — the missed questions are copied into it,
 * so its score and attempts mean something — and the button is only offered when
 * a retry would actually be shorter than the original (some right, some wrong).
 */
test('a quiz result offers to practise only the missed questions', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topicName = `Quiz retry E2E ${Date.now()}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: topicName },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `quiz-retry-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Nexus combines vector similarity with keyword search and schedules flashcards with FSRS. '.repeat(
        8,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'quiz-retry-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  // Practice → Quizzes, generate from the document (all three question kinds so
  // the stub's mcq, truefalse and short items are all kept).
  await page.getByRole('radio', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Quizzes' }).click();
  await page.getByLabel('Quiz document').selectOption({ index: 1 });
  await page.getByLabel('Short answer').check();
  await page.getByRole('button', { name: 'Generate', exact: true }).click();

  // The runner opens: answer the first wrong and the rest right, so a retry is
  // strictly shorter than the quiz.
  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible({ timeout: 30_000 });
  // The runner says how much is still blank, and cancelling after answering
  // asks before throwing the attempt away.
  await expect(page.getByText('0 of 3 answered')).toBeVisible();
  await page.getByLabel('Only keyword search').check();
  await expect(page.getByText('1 of 3 answered')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  const discard = page.getByRole('dialog', { name: 'Discard quiz attempt' });
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Cancel' }).click();
  await expect(discard).toHaveCount(0);
  await page.getByLabel('Only keyword search').check();
  await page.getByRole('radio', { name: 'True', exact: true }).check();
  await page.getByPlaceholder('Your answer…').fill('flashcard reviews');
  await page.getByRole('button', { name: 'Submit quiz' }).click();

  // Result: 2 of 3 right, so one missed question can be practised on its own.
  await expect(page.getByText(/of 3 correct/)).toBeVisible({
    timeout: 30_000,
  });
  const retry = page.getByRole('button', { name: /Practise missed \(1\)/ });
  await expect(retry).toBeVisible();
  await retry.click();

  // The retry is a new quiz: one question, titled as a retry, in the same runner.
  await expect(page.getByText(/missed \(1\)/)).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible();

  // Back in the list both quizzes exist — the original and its retry.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your quizzes' }),
  ).toBeVisible();
  await expect(
    page.locator('li').filter({ hasText: /missed \(1\)/ }),
  ).toHaveCount(1);

  // Weak spots: the missed prompt is listed with its count, and one button
  // builds a practice quiz from every weak spot at once.
  const weak = page.getByRole('region', { name: 'Weak spots' });
  await expect(weak).toBeVisible({ timeout: 15_000 });
  await expect(
    weak.getByText('What does Nexus combine for retrieval?'),
  ).toBeVisible();
  await expect(weak.getByText(/missed 1 of 1/)).toBeVisible();
  await weak.getByRole('button', { name: /Practise these \(1\)/ }).click();
  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible({ timeout: 15_000 });

  // Home answers "where do I start?" across topics: the tutor plan ranks the
  // work, and the topic row itself carries the weak-spot chip.
  await page.goto('/', { waitUntil: 'networkidle' });
  const today = page.getByRole('region', { name: 'Today' });
  await expect(
    today.getByRole('heading', { name: /^Start with / }),
  ).toBeVisible({ timeout: 15_000 });
  // The plan names whichever topic it ranks first — in a full suite that may
  // not be this one — so assert the action, and the chip on this topic's row.
  await expect(
    today.getByRole('button', { name: /^Start session$/ }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('button', { name: /Quiz retry E2E/ })
      .filter({ hasText: 'weak' })
      .first(),
  ).toBeVisible();

  // A due card, so Study now has both kinds of work and interleaves them.
  const deck = await page.request.post(`${api}/trpc/study.decks.create`, {
    data: { workspaceId: topicId, name: 'Mixed deck' },
  });
  const deckId = (await deck.json()).result.data.id;
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId,
      front: 'What is spaced repetition?',
      back: 'Reviewing at growing intervals.',
    },
  });

  // From Home, a thread's Study button starts the session directly — no stop at
  // the dashboard first.
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Study ${topicName}` }).click();

  // Mixed review: cards and the weak-spot question alternate in one run (the
  // earlier failed attempt added mistake cards too, so count the steps rather
  // than assuming two).
  const firstStep = page.getByText(/Mixed review · 1 of (\d+) · flashcard/);
  await expect(firstStep).toBeVisible({ timeout: 15_000 });
  const total = Number(
    (((await firstStep.textContent()) ?? '').match(/of (\d+)/) ?? [])[1] ?? 0,
  );
  expect(total).toBeGreaterThanOrEqual(3);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Good/ }).click();

  await expect(
    page.getByText(/Mixed review · 2 of \d+ · weak spot/),
  ).toBeVisible({ timeout: 15_000 });
  await page
    .getByRole('button', { name: 'Vector similarity and keyword search' })
    .click();
  // The toast region is also role=status; scope to the question's verdict.
  await expect(page.getByText('Correct.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByText(/Mixed review · 3 of \d+ · flashcard/),
  ).toBeVisible();

  // Finish the remaining cards, then the session reports both kinds.
  for (let step = 3; step <= total; step += 1) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: /^Good/ }).click();
  }
  await expect(
    page.getByText(
      /Session complete — .* card.* reviewed, 1 question \(1 right\)/,
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
});

test('a chat answer can become a quiz in one click', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Quiz from answer ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does Nexus combine for retrieval?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // The answer becomes the quiz's source text and opens in the Practice runner.
  await page.getByRole('button', { name: 'Quiz me' }).first().click();
  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible({ timeout: 30_000 });
});

test('mod+shift+S starts studying from Home', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Shortcut study ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  const deck = await page.request.post(`${api}/trpc/study.decks.create`, {
    data: { workspaceId: topicId, name: 'Shortcut deck' },
  });
  const deckId = (await deck.json()).result.data.id;
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId,
      front: 'What is the shortcut for?',
      back: 'Starting the next study session.',
    },
  });

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: /^Start session$/ }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await page.keyboard.press('Control+Shift+S');

  // Home picks the planned topic and the tutor session starts there.
  await expect(page).toHaveURL(/\/topics\/[0-9a-f-]{36}/, { timeout: 15_000 });
  await expect(page.getByRole('tab', { name: 'Dashboard' })).toBeVisible({
    timeout: 15_000,
  });
  // The plan's session (or a fallback study run for uncheckable weak spots) is
  // underway: tutor/mixed steps, a card, or a quiz.
  await expect(
    page
      .getByText(
        /Tutor session · \d+ of|Mixed review · \d+ of|Show answer|No cards are due|Submit quiz/,
      )
      .first(),
  ).toBeVisible({ timeout: 15_000 });
});
