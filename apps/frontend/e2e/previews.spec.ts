import { expect, test } from '@playwright/test';

/**
 * Rail previews.
 *
 * Hovering a topic or a recent chat shows what is inside without a navigation:
 * sources and kind for a topic, the last answer for a conversation. The card is
 * also reachable from the keyboard and closes on Escape.
 */
test('hovering a topic and a chat shows a preview card', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topicName = `Preview E2E ${Date.now()}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: topicName },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `preview-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from('Previews describe what is inside. '.repeat(20)),
  });
  await page
    .locator('li', { hasText: 'preview-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What is inside this topic?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // Topic preview: the rail row, not the page.
  const topicRow = page
    .getByRole('button', {
      name: new RegExp(topicName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    })
    .first();
  await topicRow.hover();
  const topicCard = page.getByRole('dialog', { name: `Preview: ${topicName}` });
  await expect(topicCard).toBeVisible({ timeout: 10_000 });
  await expect(topicCard.getByText(/1 source/)).toBeVisible();

  // Chat preview: the last answer, from the "Chats" list under the topics.
  await page.waitForTimeout(400);
  // The stub answer contains "[1]", which the title cleaner rejects, so the
  // conversation is titled from the question it started with.
  const chatRow = page
    .locator('aside')
    .getByRole('button')
    .filter({ hasText: 'What is inside this topic?' })
    .first();
  await chatRow.hover();
  const chatCard = page.getByRole('dialog', { name: /^Preview: / }).filter({
    hasText: /message/,
  });
  await expect(chatCard.first()).toBeVisible({ timeout: 10_000 });

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /^Preview: / })).toHaveCount(0);
});
