import { expect, test } from '@playwright/test';

/**
 * Plain chat (#158).
 *
 * Two contracts are browser-level here. Turning sources off must reach the
 * server as `grounded: false` — the answer then has no citations and no source
 * panel at all — and the choice must be remembered with the conversation, since
 * silently re-grounding a chat someone marked as plain changes what they said.
 */
test('plain chat: no retrieval, no citations, and the choice is remembered', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const workspaceName = `Plain chat E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: workspaceName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  // Exact names: the rail's "plain" badge on a chat row also reads "Plain
  // chat, no sources", and a loose regex would match both controls.
  const toggle = page.getByRole('button', { name: 'Sources on', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByText(/grounded in your uploaded documents/),
  ).toBeVisible();

  await toggle.click();
  const plainToggle = page.getByRole('button', {
    name: 'Plain chat',
    exact: true,
  });
  await expect(plainToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(
    page.getByText(
      'Plain chat · answers come from the model, not your documents',
    ),
  ).toBeVisible();

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is a monad, in one sentence?');
  await composer.press('Enter');
  await page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
    .first()
    .waitFor({ timeout: 30_000 });

  // No source panel on a plain answer. The citation text is not asserted here:
  // the mock provider's canned answer contains "[1]" whatever the prompt says.
  await expect(page.getByRole('button', { name: /Sources ·/ })).toHaveCount(0);

  // The conversation was stored as a plain chat. The id is read from the rail
  // query rather than the URL: the chat panel keeps the selection in state, so
  // the address bar still points at the topic.
  const recent = (await (
    await page.request.get(`${api}/trpc/chat.recent`)
  ).json()) as {
    result: {
      data: Array<{ id: string; workspaceId: string; grounded: boolean }>;
    };
  };
  const conversation = recent.result.data.find(
    (entry) => entry.workspaceId === workspaceId,
  );
  expect(conversation).toBeDefined();
  expect(conversation?.grounded).toBe(false);

  // ...and nothing was retrieved for the turn, so no message carries sources.
  const messages = (await (
    await page.request.get(
      `${api}/trpc/chat.messages?input=${encodeURIComponent(
        JSON.stringify({ conversationId: conversation?.id }),
      )}`,
    )
  ).json()) as {
    result: { data: Array<{ role: string; sources: unknown[] | null }> };
  };
  const assistantTurns = messages.result.data.filter(
    (message) => message.role === 'assistant',
  );
  expect(assistantTurns.length).toBeGreaterThan(0);
  for (const turn of assistantTurns) {
    expect(turn.sources ?? []).toHaveLength(0);
  }

  // The rail marks it plain, so "will this cite my documents?" is answerable
  // before opening it.
  await expect(page.getByTitle('Plain chat: no sources').first()).toBeVisible();

  // Reopening the conversation keeps the mode: no silent re-grounding.
  await page.goto(`/conversations/${conversation?.id}`, {
    waitUntil: 'networkidle',
  });
  const reopened = page.getByRole('button', {
    name: 'Plain chat',
    exact: true,
  });
  await expect(reopened).toHaveAttribute('aria-pressed', 'false');

  // ...and a fresh turn in the reopened conversation retrieves nothing either.
  // The client resends the flag, and the server also inherits the mode from the
  // conversation when it is absent, so neither path can re-ground this chat.
  await page.getByRole('textbox', { name: 'Message' }).fill('And in one word?');
  await page.getByRole('textbox', { name: 'Message' }).press('Enter');
  await page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
    .first()
    .waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);

  const afterReopen = (await (
    await page.request.get(
      `${api}/trpc/chat.messages?input=${encodeURIComponent(
        JSON.stringify({ conversationId: conversation?.id }),
      )}`,
    )
  ).json()) as {
    result: { data: Array<{ role: string; sources: unknown[] | null }> };
  };
  for (const turn of afterReopen.result.data.filter(
    (message) => message.role === 'assistant',
  )) {
    expect(turn.sources ?? []).toHaveLength(0);
  }
});
