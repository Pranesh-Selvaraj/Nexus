import { expect, test } from '@playwright/test';

/**
 * Follow-up suggestions under the last answer: generated after the answer
 * finishes, shown only under the newest finished answer, and clicking one
 * prefills the composer without sending it.
 */
test('a finished answer offers follow-up questions that prefill the composer', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Follow-ups E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `follow-ups-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Nexus combines vector similarity with keyword search and schedules flashcards with FSRS. '.repeat(
        8,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'follow-ups-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does Nexus combine for retrieval?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  const suggestions = page.getByRole('region', {
    name: 'Suggested follow-ups',
  });
  await expect(suggestions).toBeVisible({ timeout: 15_000 });
  await expect(suggestions.getByRole('button')).toHaveCount(3);
  await suggestions
    .getByRole('button', { name: 'Can you give a concrete example?' })
    .click();
  await expect(composer).toHaveValue('Can you give a concrete example?');
});
