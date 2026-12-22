import { expect, test } from '@playwright/test';

/**
 * Model and thinking-effort preferences are shared by Settings, Home and every
 * topic composer: changing one anywhere updates the others, and effort only
 * appears when the provider declares reasoning support for that model.
 */
test('model and thinking effort switch everywhere', async ({ page }) => {
  // Give the second model a declared reasoning capability so effort controls
  // appear. httpBatchLink can bundle this query with others, so patch the real
  // batch response at the index of chat.modelOptions instead of replacing it.
  const fakeModelOptions = {
    result: {
      data: {
        models: [
          { id: 'stub-chat-model' },
          {
            id: 'stub-chat-model-b',
            reasoning: {
              parameter: 'reasoning_effort',
              values: ['low', 'medium', 'high'],
              default: 'medium',
            },
          },
        ],
        source: 'provider',
      },
    },
  };
  await page.route('**/trpc/**', async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.includes('chat.modelOptions')) return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    if (Array.isArray(json)) {
      const names = url.pathname.replace('/trpc/', '').split(',');
      const index = names.indexOf('chat.modelOptions');
      if (index >= 0) json[index] = fakeModelOptions;
      await route.fulfill({ response, json });
    } else {
      await route.fulfill({ response, json: fakeModelOptions });
    }
  });

  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Model prefs E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;

  // A ready source makes the Home composer (and its model control) available.
  await page.goto(`/topics/${topicId}`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `model-prefs-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from('Model preferences apply everywhere. '.repeat(30)),
  });
  await page
    .locator('li', { hasText: 'model-prefs-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  // Settings → Chat & models.
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page
    .getByRole('button', { name: 'Chat & models', exact: true })
    .click();
  const defaultModel = page.getByLabel('Default model');
  await expect(defaultModel).toBeVisible();
  // Low-value operator sections no longer clutter the rail.
  for (const hidden of ['Files & storage', 'Background jobs', 'Branding']) {
    await expect(
      page.getByRole('button', { name: hidden, exact: true }),
    ).toHaveCount(0);
  }
  await defaultModel.selectOption('stub-chat-model-b');
  const settingsEffort = page.getByLabel('Thinking effort');
  await expect(settingsEffort).toHaveValue('medium');
  await settingsEffort.selectOption('high');

  // Home shows the same model and effort.
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByLabel('Model', { exact: true })).toHaveValue(
    'stub-chat-model-b',
  );
  await expect(page.getByLabel('Thinking effort')).toHaveValue('high');

  // Switching on Home updates the topic composer's initial choice.
  await page
    .getByLabel('Model', { exact: true })
    .selectOption('stub-chat-model');
  await expect(page.getByLabel('Thinking effort')).toHaveCount(0);
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('button', { name: /^Model: stub-chat-model$/ }),
  ).toBeVisible();

  // Switching in the composer flows back to Home and Settings.
  await page.getByRole('button', { name: /^Model: / }).click();
  await page
    .getByRole('listbox', { name: 'Model' })
    .getByRole('option', { name: /stub-chat-model-b/ })
    .click();
  await expect(
    page.getByRole('group', { name: 'Reasoning effort' }),
  ).toBeVisible();
  await page
    .getByRole('group', { name: 'Reasoning effort' })
    .getByRole('button', { name: 'high' })
    .click();
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByLabel('Model', { exact: true })).toHaveValue(
    'stub-chat-model-b',
  );
  await expect(page.getByLabel('Thinking effort')).toHaveValue('high');
});
