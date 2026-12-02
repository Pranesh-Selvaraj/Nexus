import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Retrieval evaluation from Settings.
 *
 * A golden question names the document that must be found; a run scores it
 * through the same pipeline chat uses and reports the three metrics. This walks
 * the whole loop in the UI against the stub provider.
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

test('a golden question is scored and the metrics are shown', async ({
  page,
}) => {
  const topicName = `Evaluation E2E ${Date.now()}`;
  const workspaceId = await createTopic(page, topicName);
  const documentName = `eval-${Date.now()}.txt`;

  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: documentName,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Chloroplasts convert light energy into chemical energy during photosynthesis. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: documentName })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Search & retrieval/ }).click();

  const card = page.getByRole('region', { name: 'Search & retrieval' }).filter({
    has: page.getByRole('heading', { name: 'Retrieval evaluation' }),
  });
  await expect(card).toBeVisible();

  // The golden set is per topic, so the card asks which one.
  await card.getByLabel('Topic to evaluate').selectOption({ label: topicName });
  await card
    .getByLabel('Golden question')
    .fill('How do chloroplasts store energy?');
  await card.getByRole('checkbox', { name: documentName }).check();
  await card.getByRole('button', { name: 'Add question' }).click();

  await expect(
    card.getByText('How do chloroplasts store energy?'),
  ).toBeVisible();
  await expect(card.getByText('1 golden question')).toBeVisible();

  await card.getByRole('button', { name: 'Run evaluation' }).click();
  await expect(card.getByText('Recall@k')).toBeVisible({ timeout: 30_000 });
  await expect(card.getByText('100%').first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(card.getByText(/found at rank 1/)).toBeVisible();

  // A second run reports a delta rather than "first run".
  await card.getByRole('button', { name: 'Run evaluation' }).click();
  await expect(card.getByText('no change').first()).toBeVisible({
    timeout: 30_000,
  });
});
