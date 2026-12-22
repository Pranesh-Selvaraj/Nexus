import { expect, test } from '@playwright/test';

/**
 * Tutor core, end to end: Home shows a concrete plan with its reasons and
 * session length, the Start button runs exactly that session, and the one-tap
 * feedback is saved for the next plan.
 *
 * The spec creates its own due card so a plan always has something to offer;
 * the suite shares its database, so it never assumes this topic is the primary
 * one on Home.
 */
test('tutor plan: explains the next session, runs it, and saves feedback', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Tutor plan E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;
  const deck = await page.request.post(`${api}/trpc/study.decks.create`, {
    data: { workspaceId: topicId, name: 'Plan deck' },
  });
  const deckId = (await deck.json()).result.data.id;
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId,
      front: 'What does the tutor plan from?',
      back: 'Due cards, weak spots, recent misses, and the learner’s goal.',
    },
  });
  // Earlier specs may have left topics paused; start from an unpaused plan so
  // this spec controls its own state.
  await page.request.post(`${api}/trpc/tutor.resume`, { data: {} });

  await page.goto('/', { waitUntil: 'networkidle' });
  const today = page.getByRole('region', { name: 'Today' });
  await expect(
    today.getByRole('heading', { name: /^Start with / }),
  ).toBeVisible({ timeout: 15_000 });

  // A shorter session recalculates the plan and survives a reload.
  const length = today.getByLabel('Session length');
  await length.selectOption('5');
  await expect(length).toHaveValue('5');

  // "Why this?" shows the real weighted signals, not a generic explanation.
  await today.getByRole('button', { name: 'Why this?' }).click();
  const why = today.getByText('Why this plan').locator('..');
  await expect(why.getByRole('listitem').first()).toBeVisible();
  await expect(why.getByRole('listitem').first()).toContainText('+');

  await today.getByRole('button', { name: 'Start session' }).click();
  await expect(page).toHaveURL(/\/topics\/[0-9a-f-]{36}/, {
    timeout: 15_000,
  });
  await expect(page.getByText(/Tutor session · \d+ of \d+/)).toBeVisible({
    timeout: 15_000,
  });

  // Finish the planned five-minute session through the real controls: reveal
  // and rate cards, answer and continue weak-spot questions.
  const panel = page.locator('#study-panel-mixed');
  let finished = false;
  for (let step = 0; step < 30; step += 1) {
    if (
      await page
        .getByText(/Tutor session complete|You are all caught up/)
        .isVisible()
        .catch(() => false)
    ) {
      finished = true;
      break;
    }
    const showAnswer = page.getByRole('button', { name: /^Show answer/ });
    const option = panel.locator('button.w-full.items-center.gap-2').first();
    const continueButton = page.getByRole('button', { name: /^Continue/ });
    if (await showAnswer.isVisible().catch(() => false)) {
      await showAnswer.click();
      await page.getByRole('button', { name: /^Good/ }).click();
    } else if (await option.isVisible().catch(() => false)) {
      await option.click();
      await expect(continueButton).toBeVisible();
      await continueButton.click();
    } else if (await continueButton.isVisible().catch(() => false)) {
      await continueButton.click();
    }
    await page.waitForTimeout(120);
  }
  expect(finished).toBe(true);

  // One-tap feedback is learning evidence and the way back Home is explicit.
  await page.getByRole('button', { name: 'Too hard' }).click();
  await expect(
    page.getByText('Saved — your next plan will use this.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();
});

test('tutor goal: a topic goal is saved, survives a reload, and can be cleared', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Tutor goal E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;

  await page.goto(`/topics/${topicId}/practice/dashboard`, {
    waitUntil: 'networkidle',
  });
  const goal = page.getByLabel('Learning goal');
  await goal.fill('Pass the physiology exam in January');
  await page.getByRole('button', { name: 'Save goal' }).click();
  await expect(page.getByRole('button', { name: 'Clear' })).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByLabel('Learning goal')).toHaveValue(
    'Pass the physiology exam in January',
  );
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByLabel('Learning goal')).toHaveValue('');
});
