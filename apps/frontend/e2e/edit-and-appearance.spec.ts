import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Editing a question and reading comfort.
 *
 * Editing must not destroy the answer you already got: the edited question is
 * asked in a forked conversation that keeps every earlier turn, and the original
 * stays intact. Reading comfort is per device and survives a reload.
 */

function apiBase(): string {
  return `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
}

async function createTopic(page: Page, name: string): Promise<string> {
  const response = await page.request.post(
    `${apiBase()}/trpc/workspace.create`,
    { data: { name } },
  );
  const created = (await response.json()) as {
    result: { data: { id: string } };
  };
  return created.result.data.id;
}

async function ask(page: Page, question: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill(question);
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .last(),
  ).toBeVisible({ timeout: 30_000 });
}

async function latestConversationId(
  page: Page,
  workspaceId: string,
): Promise<string | null> {
  const response = await page.request.get(
    `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
      JSON.stringify({ workspaceId }),
    )}`,
  );
  const body = (await response.json()) as {
    result: { data: Array<{ id: string }> };
  };
  return body.result.data[0]?.id ?? null;
}

async function messages(page: Page, conversationId: string) {
  const response = await page.request.get(
    `${apiBase()}/trpc/chat.messages?input=${encodeURIComponent(
      JSON.stringify({ conversationId }),
    )}`,
  );
  const body = (await response.json()) as {
    result: { data: Array<{ role: string; content: string }> };
  };
  return body.result.data;
}

test('editing a question forks the conversation and keeps the original', async ({
  page,
}) => {
  const workspaceId = await createTopic(page, `Edit E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `edit-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'edit-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  await ask(page, 'What does hybrid retrieval fuse?');
  // The topic view keeps its own URL until a conversation is opened, so read
  // the id from the API rather than the address bar.
  const originalId = await expect
    .poll(async () => latestConversationId(page, workspaceId), {
      timeout: 30_000,
    })
    .not.toBeNull()
    .then(() => latestConversationId(page, workspaceId));
  expect(originalId).toBeTruthy();

  await ask(page, 'Why does that matter for study?');
  // The stored answer, not the live bubble: the fork copies rows, so wait for
  // the second exchange to be persisted.
  await expect
    .poll(async () => (await messages(page, originalId!)).length, {
      timeout: 30_000,
    })
    .toBe(4);

  const conversations = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string; title: string }> } };
  const original = conversations.result.data.find(
    (conversation) => conversation.id === originalId,
  )!;
  const originalMessages = await messages(page, original.id);
  expect(originalMessages).toHaveLength(4);

  // Edit the second question: the fork keeps the first exchange.
  await page.getByRole('button', { name: 'Edit question' }).last().click();
  const editor = page.getByRole('textbox', { name: 'Edit question' });
  await expect(editor).toHaveValue('Why does that matter for study?');
  await editor.fill('What does fusion mean here?');
  await page.getByRole('button', { name: 'Save & ask' }).click();

  // The fork becomes the active conversation without a navigation that would
  // remount the panel mid-stream, so read it from the API.
  await expect
    .poll(async () => latestConversationId(page, workspaceId), {
      timeout: 30_000,
    })
    .not.toBe(originalId);
  const forkedId = (await latestConversationId(page, workspaceId))!;
  expect(forkedId).not.toBe(originalId);

  await expect
    .poll(async () => (await messages(page, forkedId)).length, {
      timeout: 30_000,
    })
    .toBe(4);

  const forked = await messages(page, forkedId);
  // The copied history carries the same turns (the conversation id is new).
  expect(forked[0]).toMatchObject({
    role: 'user',
    content: originalMessages[0]!.content,
  });
  expect(forked[1]).toMatchObject({
    role: 'assistant',
    content: originalMessages[1]!.content,
  });
  expect(forked[2]).toMatchObject({
    role: 'user',
    content: 'What does fusion mean here?',
  });
  expect(forked[3]?.role).toBe('assistant');

  // The original is untouched, and the fork is titled as an edit.
  const after = await messages(page, original.id);
  expect(after).toHaveLength(4);
  const list = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string; title: string }> } };
  const fork = list.result.data.find(
    (conversation) => conversation.id === forkedId,
  );
  expect(fork?.title).toContain('(edited)');
});

test('reading comfort is per device and survives a reload', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });
  const group = page.getByRole('group', { name: 'Text size' });
  await expect(group).toBeVisible();

  await group.getByRole('button', { name: 'Large' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatFont))
    .toBe('large');

  const width = page.getByRole('group', { name: 'Reading width' });
  await width.getByRole('button', { name: 'Narrow' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatWidth))
    .toBe('narrow');

  await page.reload({ waitUntil: 'networkidle' });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatFont))
    .toBe('large');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatWidth))
    .toBe('narrow');

  // Back to the defaults so the suite leaves the profile as it found it.
  await page.getByRole('button', { name: 'Reset reading comfort' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatFont))
    .toBe('default');
});
