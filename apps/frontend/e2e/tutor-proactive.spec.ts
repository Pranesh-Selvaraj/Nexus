import { expect, test } from '@playwright/test';

/**
 * Phase 15c — timing, cadence, proactive in-app presence and action budgets.
 *
 * The e2e stack disables the worker's repeatable proactive job so the spec can
 * drive the exact same `tutor.proactiveCheck` path deterministically. The
 * checks cover quiet hours, snooze, delivery, cooldown, daily cap, the bell,
 * the non-blocking Home suggestion, settings persistence and both daily
 * budgets (research proposals and model calls).
 */
test('proactive tutor: quiet hours, snooze, delivery, cap, bell, Home and settings', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Proactive E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;
  const deck = await page.request.post(`${api}/trpc/study.decks.create`, {
    data: { workspaceId: topicId, name: 'Proactive deck' },
  });
  const deckId = (await deck.json()).result.data.id;
  await page.request.post(`${api}/trpc/study.cards.create`, {
    data: {
      deckId,
      front: 'What does a proactive prompt respect?',
      back: 'Quiet hours, daily cap, cooldown and Not now.',
    },
  });
  await page.request.post(`${api}/trpc/tutor.resume`, { data: {} });

  const setProactive = (settings: {
    enabled: boolean;
    dailyCap: number;
    quietStartMinute: number;
    quietEndMinute: number;
    timezone: string;
  }) =>
    page.request.post(`${api}/trpc/tutor.setProactiveSettings`, {
      data: settings,
    });
  const check = async () => {
    const response = await page.request.post(
      `${api}/trpc/tutor.proactiveCheck`,
      { data: {} },
    );
    return (await response.json()).result.data as {
      delivered: boolean;
      reason: string;
      workspaceId?: string | null;
      title?: string | null;
    };
  };

  try {
    // --- quiet hours: wrap the current UTC minute ------------------------
    const now = new Date();
    const minute = now.getUTCHours() * 60 + now.getUTCMinutes();
    const quietStartMinute = (minute + 1440 - 5) % 1440;
    const quietEndMinute = (minute + 30) % 1440;
    await setProactive({
      enabled: true,
      dailyCap: 3,
      quietStartMinute,
      quietEndMinute,
      timezone: 'UTC',
    });
    expect(await check()).toMatchObject({
      delivered: false,
      reason: 'quiet_hours',
    });

    // --- snooze: pausing every topic leaves nothing to suggest -----------
    const workspaces = (await (
      await page.request.get(`${api}/trpc/workspace.list`)
    ).json()) as { result: { data: Array<{ id: string }> } };
    for (const workspace of workspaces.result.data) {
      await page.request.post(`${api}/trpc/tutor.notNow`, {
        data: { workspaceId: workspace.id },
      });
    }
    await setProactive({
      enabled: true,
      dailyCap: 3,
      quietStartMinute: 0,
      quietEndMinute: 0,
      timezone: 'UTC',
    });
    expect(await check()).toMatchObject({
      delivered: false,
      reason: 'snoozed',
    });

    // --- resume and deliver one non-blocking suggestion ------------------
    await page.request.post(`${api}/trpc/tutor.resume`, { data: {} });
    const delivered = await check();
    expect(delivered.delivered).toBe(true);
    expect(delivered.reason).toBe('delivered');
    expect(delivered.title).toContain('Ready when you are:');
    expect(delivered.workspaceId).toBeTruthy();

    // --- cooldown, then daily cap -----------------------------------------
    expect(await check()).toMatchObject({
      delivered: false,
      reason: 'cooldown',
    });
    await setProactive({
      enabled: true,
      dailyCap: 1,
      quietStartMinute: 0,
      quietEndMinute: 0,
      timezone: 'UTC',
    });
    expect(await check()).toMatchObject({
      delivered: false,
      reason: 'daily_cap',
    });

    // --- the bell and the Home banner show the same suggestion -----------
    await page.goto('/', { waitUntil: 'networkidle' });
    const banner = page.getByRole('region', { name: 'Tutor suggestion' });
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toContainText(delivered.title ?? '');
    await expect(banner).toContainText('Nothing starts until you press Start');

    const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
    await sidebar.getByRole('button', { name: /Notifications/ }).click();
    const bell = page.getByRole('dialog', { name: 'Notifications' });
    await expect(bell).toBeVisible();
    await expect(bell).toContainText(delivered.title ?? '');
    await page.keyboard.press('Escape');

    // Dismissing the banner marks it read and hides it; no modal appeared.
    await banner.getByRole('button', { name: 'Dismiss' }).click();
    await expect(banner).toBeHidden();

    // --- Settings: preferences persist and Check now runs the same rules --
    await page.goto('/settings', { waitUntil: 'networkidle' });
    await page
      .getByRole('button', { name: /Tutor & prompts/ })
      .first()
      .click();
    const enabled = page.getByLabel('Proactive suggestions');
    await expect(enabled).toBeVisible({ timeout: 15_000 });
    await expect(enabled).toBeChecked();
    await expect(page.getByLabel('Daily prompt limit')).toHaveValue('1');
    await expect(page.getByLabel('Quiet hours start')).toHaveValue('00:00');
    await expect(page.getByLabel('Quiet hours end')).toHaveValue('00:00');
    await expect(page.getByText(/1 prompt delivered/)).toBeVisible();

    await enabled.uncheck();
    await expect(enabled).not.toBeChecked();
    await expect(enabled).toBeEnabled();
    await page.reload({ waitUntil: 'networkidle' });
    await page
      .getByRole('button', { name: /Tutor & prompts/ })
      .first()
      .click();
    await expect(page.getByLabel('Proactive suggestions')).not.toBeChecked({
      timeout: 15_000,
    });

    // Turn it back on; Check now hits the cap and says so honestly.
    const reEnabled = page.getByLabel('Proactive suggestions');
    await reEnabled.check();
    await expect(reEnabled).toBeChecked();
    await expect(reEnabled).toBeEnabled();
    await page
      .getByRole('button', { name: 'Check for a suggestion now' })
      .click();
    await expect(page.getByText(/prompt limit is reached/)).toBeVisible({
      timeout: 15_000,
    });
  } finally {
    await setProactive({
      enabled: true,
      dailyCap: 1,
      quietStartMinute: 22 * 60,
      quietEndMinute: 8 * 60,
      timezone: 'UTC',
    });
    await page.request.post(`${api}/trpc/tutor.resume`, { data: {} });
    await page.request.post(`${api}/trpc/notifications.markRead`, {
      data: {},
    });
  }
});

test('daily action budgets cap research proposals and model calls', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const readBudgets = async () => {
    const response = await page.request.get(`${api}/trpc/usage.budgets`);
    const json = (await response.json()) as {
      result: {
        data: {
          day: string;
          modelCalls: { used: number; limit: number };
          researchProposals: { used: number; limit: number };
        };
      };
    };
    return json.result.data;
  };
  const setSetting = (key: string, value: string | number) =>
    page.request.post(`${api}/trpc/settings.update`, {
      data: { key, value: String(value) },
    });

  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Budgets E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;

  try {
    // --- research proposals ---------------------------------------------
    const beforeResearch = await readBudgets();
    await setSetting(
      'usage.researchProposalsPerDay',
      beforeResearch.researchProposals.used + 1,
    );
    const first = await page.request.post(`${api}/trpc/research.propose`, {
      data: { workspaceId: topicId, goal: 'How photosynthesis converts light' },
    });
    expect(first.ok()).toBe(true);
    const second = await page.request.post(`${api}/trpc/research.propose`, {
      data: { workspaceId: topicId, goal: 'How photosynthesis converts light' },
    });
    expect(second.ok()).toBe(false);
    expect(await second.text()).toContain('Daily research budget reached');
    await setSetting('usage.researchProposalsPerDay', 100);

    // --- model calls ------------------------------------------------------
    const beforeModel = await readBudgets();
    expect(beforeModel.modelCalls.used).toBeGreaterThanOrEqual(0);
    await setSetting('usage.modelCallsPerDay', beforeModel.modelCalls.used + 1);

    await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
    // Plain chat avoids retrieval/embeddings; the answer is one model call.
    await page
      .getByRole('button', { name: /^(Sources on|Plain chat)$/ })
      .click();
    const composer = page.getByRole('textbox', { name: 'Message' });
    await composer.fill('What is photosynthesis?');
    await composer.press('Enter');
    await expect(
      page.getByText(/Stub answer: Nexus is a retrieval-augmented/).first(),
    ).toBeVisible({ timeout: 30_000 });

    // The next turn is blocked before any provider work happens.
    await composer.fill('And what is chlorophyll?');
    await composer.press('Enter');
    await expect(
      page.getByText(/Daily model-call budget reached/).first(),
    ).toBeVisible({ timeout: 30_000 });
  } finally {
    await setSetting('usage.researchProposalsPerDay', 100);
    await setSetting('usage.modelCallsPerDay', 2000);
  }
});
