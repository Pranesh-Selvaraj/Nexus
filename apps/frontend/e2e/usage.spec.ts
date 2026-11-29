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
        JSON.stringify({ from: iso(today), to: iso(today) }),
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
