import { expect, test } from '@playwright/test';

/**
 * First-run provider setup.
 *
 * The wizard has to be reachable before anything works, probe a draft endpoint
 * before saving it, and end on evidence (the probe's own steps) rather than a
 * "saved" message. This walks it against the stub provider.
 */
test('a provider can be set up from the connections panel, with a verified probe', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });

  await page.getByRole('button', { name: 'Set up a provider' }).click();
  const wizard = page.getByRole('dialog', { name: 'Set up a provider' });
  await expect(wizard).toBeVisible();
  await expect(wizard.getByText('Step 1 of 3')).toBeVisible();

  // A custom OpenAI-compatible endpoint, so the test controls the base URL.
  await wizard
    .getByRole('button', { name: /Another OpenAI-compatible endpoint/ })
    .click();
  await expect(wizard.getByText('Step 2 of 3')).toBeVisible();

  // The suite's mock provider runs on its own port (default 3319) so a dev
  // stack on 3310 can never answer for the tests with stale stub behaviour.
  const mockOpenAiPort = process.env.MOCK_OPENAI_PORT ?? '3319';
  await wizard
    .getByLabel('API base URL')
    .fill(`http://localhost:${mockOpenAiPort}/v1`);
  await wizard.getByLabel('Chat model').fill('stub-chat-model');

  // The draft endpoint is probed before it is saved.
  await wizard.getByRole('button', { name: 'Fetch models' }).click();
  await expect(page.getByText(/models available/)).toBeVisible({
    timeout: 30_000,
  });

  await wizard.getByRole('button', { name: 'Save and test' }).click();
  await expect(wizard.getByText('Step 3 of 3')).toBeVisible({
    timeout: 30_000,
  });
  await expect(wizard.getByText('Chat verified')).toBeVisible({
    timeout: 30_000,
  });
  await expect(wizard.getByText('Embeddings verified')).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    wizard.getByRole('button', { name: 'Done', exact: true }),
  ).toBeVisible();
  await wizard.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(wizard).toBeHidden();

  // The connection panel now reports the saved endpoint as ready.
  await expect(page.getByText(/connections ready/)).toBeVisible();
});

test('the setup is offered from Home only when nothing is connected', async ({
  page,
}) => {
  // The e2e instance is connected (the stub is loopback), so Home stays quiet.
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('region', { name: 'Provider setup' }),
  ).toHaveCount(0);
});
