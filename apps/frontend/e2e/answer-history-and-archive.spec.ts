import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Answers per turn, a reason on a 👎, and archiving.
 *
 * Regenerating must keep the answer it replaces (so the two can be compared),
 * a 👎 must be able to carry one line of why, and archiving must hide a
 * conversation without deleting it.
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

interface StoredMessage {
  id: string;
  role: string;
  content: string;
  feedbackComment: string | null;
  answerIndex?: number;
  answerCount?: number;
}

async function storedMessages(
  page: Page,
  conversationId: string,
): Promise<StoredMessage[]> {
  const response = await page.request.get(
    `${apiBase()}/trpc/chat.messages?input=${encodeURIComponent(
      JSON.stringify({ conversationId }),
    )}`,
  );
  const body = (await response.json()) as {
    result: { data: StoredMessage[] };
  };
  return body.result.data;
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
    result: { data: Array<{ id: string; archived?: boolean }> };
  };
  return body.result.data[0]?.id ?? null;
}

test('regenerating keeps every answer, and the reason on a 👎 is stored', async ({
  page,
}) => {
  const workspaceId = await createTopic(page, `History E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `history-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'history-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect
    .poll(
      async () => {
        const id = await latestConversationId(page, workspaceId);
        if (!id) return 0;
        return (await storedMessages(page, id)).length;
      },
      { timeout: 30_000 },
    )
    .toBe(2);

  const conversationId = (await latestConversationId(page, workspaceId))!;

  // Two regenerations: the turn ends up with three answers, newest active.
  for (const expected of [2, 3]) {
    await page.getByRole('button', { name: 'Regenerate' }).click();
    await expect
      .poll(
        async () => {
          const messages = await storedMessages(page, conversationId);
          const answer = messages.filter((m) => m.role === 'assistant').at(-1);
          return answer?.answerCount ?? 0;
        },
        { timeout: 30_000 },
      )
      .toBe(expected);
  }

  // The footer says where you are, and moving back changes the stored answer.
  await expect(page.getByLabel('Answer versions')).toContainText('3/3');
  await page.getByRole('button', { name: 'Previous answer' }).click();
  await expect
    .poll(async () => {
      const messages = await storedMessages(page, conversationId);
      return messages.filter((m) => m.role === 'assistant').at(-1)?.answerIndex;
    })
    .toBe(2);
  await expect(page.getByLabel('Answer versions')).toContainText('2/3');

  // A 👎 can carry one line of why.
  await page.getByRole('button', { name: 'Not helpful' }).click();
  const reason = page.getByRole('textbox', {
    name: 'What was wrong with this answer',
  });
  await expect(reason).toBeVisible();
  await reason.fill('cited the wrong page');
  await reason.press('Enter');
  await expect
    .poll(async () => {
      const messages = await storedMessages(page, conversationId);
      return messages.filter((m) => m.role === 'assistant').at(-1)
        ?.feedbackComment;
    })
    .toBe('cited the wrong page');
  await expect(page.getByText('cited the wrong page')).toBeVisible();
});

test('a conversation can be archived and restored', async ({ page }) => {
  const workspaceId = await createTopic(page, `Archive E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is retrieval?');
  await composer.press('Enter');
  await expect(page.getByText('1 message').first()).toBeVisible({
    timeout: 30_000,
  });

  // Archive it: the history list drops it, the archived section keeps it.
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(page.getByText(/^Archived \(1\)$/)).toBeVisible();
  await expect(page.getByText('No past chats yet')).toBeVisible();

  const listed = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ archived?: boolean }> } };
  expect(listed.result.data[0]?.archived).toBe(true);

  // Restore brings it back to the history list.
  await page.getByRole('button', { name: /^Restore conversation: / }).click();
  await expect(page.getByText('No past chats yet')).toHaveCount(0);
  await expect(page.getByText(/^Archived \(/)).toHaveCount(0);
});
