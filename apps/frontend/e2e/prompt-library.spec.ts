import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * The prompt library: save a prompt in Settings, use it as a `/` command in the
 * composer, and fill its `{{variables}}` before it is inserted.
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

test('a saved prompt becomes a / command that asks for its variables', async ({
  page,
}) => {
  const name = `Explain level ${Date.now()}`;
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Tutor & prompts/ }).click();

  const library = page
    .getByRole('region', { name: 'Tutor & prompts' })
    .filter({ has: page.getByRole('heading', { name: 'Prompt library' }) });
  await expect(library).toBeVisible();

  await page.getByLabel('Prompt name').fill(name);
  await page
    .getByLabel('Prompt body')
    .fill('Explain {{topic}} for a {{level}} learner, then ask one question.');
  await expect(
    page.getByText('The composer will ask for: topic, level'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save prompt' }).click();
  await expect(
    page.getByText(`/${name.toLowerCase().replace(/\s+/g, '-')}`),
  ).toBeVisible();

  // The composer lists it under the built-in moves.
  const workspaceId = await createTopic(page, `Prompts E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.click();
  await composer.pressSequentially(`/${name.split(' ')[0]}`);
  const palette = page.getByRole('listbox', { name: 'Composer commands' });
  await expect(palette).toBeVisible();
  const option = palette.getByRole('option').filter({ hasText: name });
  await expect(option).toBeVisible();
  await option.click();

  // Variables are asked for before insertion, and the filled prompt is editable.
  const dialog = page.getByRole('dialog', { name: `Fill in ${name}` });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('topic').fill('osmosis');
  await dialog.getByLabel('level').fill('beginner');
  await dialog.getByRole('button', { name: 'Insert' }).click();
  await expect(dialog).toBeHidden();
  await expect(composer).toHaveValue(
    'Explain osmosis for a beginner learner, then ask one question.',
  );

  // Clean up so the profile's library does not grow across runs.
  const prompts = (await (
    await page.request.get(`${apiBase()}/trpc/prompts.list`)
  ).json()) as { result: { data: Array<{ id: string; name: string }> } };
  const saved = prompts.result.data.find((prompt) => prompt.name === name);
  if (saved) {
    await page.request.post(`${apiBase()}/trpc/prompts.remove`, {
      data: { id: saved.id },
    });
  }
});

test('settings lists sessions and accounts without exposing tokens', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Access & integrations/ }).click();

  const access = page.getByRole('region', { name: 'Access & integrations' });
  await expect(
    access.getByRole('heading', { name: 'Your sessions' }),
  ).toBeVisible();
  await expect(access.getByRole('heading', { name: 'Accounts' })).toBeVisible();

  // The e2e instance runs without sign-in, so the honest empty state is shown
  // rather than a fabricated session.
  await expect(access.getByText(/No active sessions/)).toBeVisible();
  await expect(access.getByText('local@nexus.dev').first()).toBeVisible();

  // No token material anywhere on the page.
  const html = await access.innerHTML();
  expect(html).not.toMatch(/nexus_session=/);
});
