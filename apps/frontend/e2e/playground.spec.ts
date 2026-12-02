import { expect, test } from '@playwright/test';

/**
 * The playground: a raw completion with no retrieval, and a route to the prompt
 * library once the instruction is worth keeping.
 */
test('a prompt can be tried and saved from the playground', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const name = `Playground ${Date.now()}`;

  await page.goto('/playground', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { level: 1, name: 'Playground' }),
  ).toBeVisible();

  await page
    .getByLabel('System prompt')
    .fill('Be a patient tutor. Answer in one sentence.');
  await page
    .getByRole('textbox', { name: 'Turn 1', exact: true })
    .fill('What is retrieval?');
  await page.getByRole('button', { name: 'Run', exact: true }).click();

  // The stub answers through the ordinary chat provider; the result shows the
  // answer and what it cost (the model name comes from the configured setting).
  const result = page.getByRole('region', { name: 'Result' });
  await expect(
    result.getByText(/Stub answer: Nexus is a retrieval-augmented/),
  ).toBeVisible({ timeout: 30_000 });
  await expect(result.getByText(/tokens/)).toBeVisible();

  // The instruction can be kept as a prompt from here.
  await page.getByLabel('Prompt name').fill(name);
  await page.getByRole('button', { name: 'Save as prompt' }).click();
  await expect(page.getByText('Saved to the prompt library')).toBeVisible({
    timeout: 15_000,
  });

  const prompts = (await (
    await page.request.get(`${api}/trpc/prompts.list`)
  ).json()) as { result: { data: Array<{ name: string; body: string }> } };
  const saved = prompts.result.data.find((prompt) => prompt.name === name);
  expect(saved?.body).toContain('Be a patient tutor');

  // Clean up so the profile's library does not grow across runs.
  const list = (await (
    await page.request.get(`${api}/trpc/prompts.list`)
  ).json()) as { result: { data: Array<{ id: string; name: string }> } };
  const match = list.result.data.find((prompt) => prompt.name === name);
  if (match) {
    await page.request.post(`${api}/trpc/prompts.remove`, {
      data: { id: match.id },
    });
  }
});

test('two models can be compared on the same turns', async ({ page }) => {
  await page.goto('/playground', { waitUntil: 'networkidle' });

  await page.getByRole('radio', { name: 'Compare models' }).click();
  await page
    .getByLabel('Models to compare')
    .fill('stub-chat-model, other-model');
  await page
    .getByRole('textbox', { name: 'Turn 1', exact: true })
    .fill('What is hybrid retrieval?');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();

  // One card per model, each with its own answer and token count.
  const result = page.getByRole('region', { name: 'Result' });
  await expect(result.getByText('stub-chat-model')).toBeVisible({
    timeout: 30_000,
  });
  await expect(result.getByText('other-model')).toBeVisible();
  await expect(
    result.getByText(/Stub answer: Nexus is a retrieval-augmented/),
  ).toHaveCount(2);
  await expect(result.getByText(/tokens/).first()).toBeVisible();
});
