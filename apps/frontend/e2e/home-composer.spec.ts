import { expect, test } from '@playwright/test';

/**
 * Home's single "Ask anything" composer (issue #226), inspired by the calm
 * greeting-first home: pick a topic, type a question, press Enter, and land in
 * that topic's chat with the question still editable and focused — never sent.
 */
test('home composer: greeting, topic picker, and a prefilled chat draft', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Home composer E2E ${Date.now()}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name },
  });
  const topicId = (await topic.json()).result.data.id;

  // A ready source makes the topic eligible for grounded questions.
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `home-source-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Mitochondria produce ATP through cellular respiration. '.repeat(30),
    ),
  });
  await page
    .locator('li', { hasText: 'home-source-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', {
      name: /Good (morning|afternoon|evening)/,
    }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText('What do you want to learn today?'),
  ).toBeVisible();

  const question = 'What do mitochondria produce?';
  const ask = page.getByPlaceholder('Ask anything about your sources…');
  const send = page.getByRole('button', {
    name: 'Open chat with this question',
  });
  await expect(ask).toBeVisible();
  await expect(send).toBeDisabled();
  await page.getByLabel('Ask in').selectOption(topicId);
  await ask.fill(question);
  await expect(send).toBeEnabled();
  await ask.press('Enter');

  await expect(page).toHaveURL(new RegExp(`/topics/${topicId}$`), {
    timeout: 15_000,
  });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await expect(composer).toHaveValue(question, { timeout: 15_000 });
  await expect(composer).toBeFocused();
  // Filled in, not sent: the only occurrence is inside the composer.
  await expect(page.getByText(question)).toHaveCount(1);
});
