import { expect, test } from '@playwright/test';

/**
 * Usage tracking (issue #83). The numbers must come from what the provider
 * reported on the answer, so this asks a real question and then reads the
 * aggregate back — a dashboard that computes from nothing would look fine and
 * mean nothing.
 */
test('usage: an answer is counted with its tokens', async ({ page }) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const topicName = `Usage E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: topicName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is hybrid retrieval?');
  await composer.press('Enter');
  await page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
    .first()
    .waitFor({ timeout: 30_000 });

  const today = new Date();
  const iso = (date: Date) =>
    `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}-${`${date.getDate()}`.padStart(2, '0')}`;
  const summary = (await (
    await page.request.get(
      `${api}/trpc/usage.summary?input=${encodeURIComponent(
        JSON.stringify({
          from: iso(today),
          to: iso(today),
          // The topic list is top-N by tokens; scope to this topic so a busy
          // suite cannot push it out of the summary.
          workspaceId,
        }),
      )}`,
    )
  ).json()) as {
    result: {
      data: {
        answers: number;
        totalTokens: number;
        topics: Array<{ workspaceId: string }>;
        costUsd: number | null;
      };
    };
  };

  expect(summary.result.data.answers).toBeGreaterThanOrEqual(1);
  expect(summary.result.data.totalTokens).toBeGreaterThan(0);
  expect(
    summary.result.data.topics.map((topic) => topic.workspaceId),
  ).toContain(workspaceId);
  // No prices configured in the e2e stack: cost is unknown, not zero.
  expect(summary.result.data.costUsd).toBeNull();
});

test('usage attributes answers to the account that asked, for the owner', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const workspace = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Usage attribution ${Date.now()}` },
  });
  const workspaceId = (await workspace.json()).result.data.id;

  // A real streamed answer is what writes the attribution.
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `usage-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from('Tokens are counted per answer. '.repeat(20)),
  });
  await page
    .locator('li', { hasText: 'usage-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('How are tokens counted?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  const from = '1970-01-01';
  const to = '2100-01-01';
  const rows = (await (
    await page.request.get(
      `${api}/trpc/usage.byUser?input=${encodeURIComponent(
        JSON.stringify({ from, to, timeZone: 'UTC' }),
      )}`,
    )
  ).json()) as {
    result: {
      data: Array<{
        userId: string | null;
        answers: number;
        totalTokens: number;
        topics: number;
      }>;
    };
  };
  const attributed = rows.result.data.find((row) => row.userId !== null);
  expect(attributed).toBeTruthy();
  expect(attributed?.answers).toBeGreaterThanOrEqual(1);
  expect(attributed?.totalTokens).toBeGreaterThan(0);

  // The owner sees the table; it names the account that asked.
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Usage & cost/ }).click();
  const card = page
    .getByRole('region', { name: 'Usage & cost' })
    .filter({ has: page.getByText('By account') });
  await expect(card).toBeVisible();
  await expect(card.getByText('local@nexus.dev').first()).toBeVisible();
});
