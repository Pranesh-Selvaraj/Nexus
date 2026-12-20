import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Editing a question and reading comfort.
 *
 * Editing is a correction, not a branch: the question is rewritten in place and
 * the turns after it are removed, because they answered the old wording. The
 * same conversation answers the edited question again — a correction used to
 * create a second "(edited)" conversation. Reading comfort is per device.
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

test('editing a question re-asks it in the same conversation', async ({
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
  const conversationId = await expect
    .poll(async () => latestConversationId(page, workspaceId), {
      timeout: 30_000,
    })
    .not.toBeNull()
    .then(() => latestConversationId(page, workspaceId));
  expect(conversationId).toBeTruthy();

  await ask(page, 'Why does that matter for study?');
  await expect
    .poll(async () => (await messages(page, conversationId!)).length, {
      timeout: 30_000,
    })
    .toBe(4);

  const before = await messages(page, conversationId!);
  expect(before).toHaveLength(4);

  // Edit the second question. There is exactly one conversation before and
  // after, which is the point: a correction used to create a "(edited)" twin.
  await page.getByRole('button', { name: 'Edit question' }).last().click();
  const editor = page.getByRole('textbox', { name: 'Edit question' });
  await expect(editor).toHaveValue('Why does that matter for study?');
  await editor.fill('What does fusion mean here?');
  // The box says what saving costs: the answer to the old wording goes with it.
  await expect(
    page.getByText(
      /Saving re-asks this question here and removes 1 later message/,
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save & ask' }).click();

  // Same conversation — the topic view keeps its own URL, so ask the API — and
  // four messages again: question, answer. Poll on the *content*, not the count:
  // the count is still 4 for a moment after the click, before the edit lands.
  await expect
    .poll(async () => latestConversationId(page, workspaceId), {
      timeout: 30_000,
    })
    .toBe(conversationId);
  await expect
    .poll(
      async () => {
        const rows = await messages(page, conversationId!);
        return (
          rows.length === 4 &&
          rows[2]?.content === 'What does fusion mean here?'
        );
      },
      { timeout: 30_000 },
    )
    .toBe(true);

  const after = await messages(page, conversationId!);
  expect(after).toHaveLength(4);
  // The first exchange is untouched; the edited question replaced the old one,
  // and the old answer is gone with it.
  expect(after[0]).toMatchObject({
    role: 'user',
    content: before[0]!.content,
  });
  expect(after[1]).toMatchObject({
    role: 'assistant',
    content: before[1]!.content,
  });
  expect(after[2]).toMatchObject({
    role: 'user',
    content: 'What does fusion mean here?',
  });
  expect(after[3]?.role).toBe('assistant');

  const list = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string; title: string }> } };
  // One conversation, and it is not titled as an edit.
  expect(
    list.result.data.filter((item) => item.id === conversationId),
  ).toHaveLength(1);
  expect(list.result.data.some((item) => item.title.includes('(edited)'))).toBe(
    false,
  );
});

test('reading comfort is per device and survives a reload', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });
  // Settings opens on Models & providers; reading comfort is under Appearance.
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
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

  // Back to the defaults so the suite leaves the profile as it found it. A
  // reload resets the section, so Appearance has to be picked again first.
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Reset appearance' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.chatFont))
    .toBe('default');
});
