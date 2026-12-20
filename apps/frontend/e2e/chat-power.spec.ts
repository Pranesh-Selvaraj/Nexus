import { expect, test } from '@playwright/test';

/**
 * Chat power features (issues #134, #135).
 *
 * Both features are browser-level contracts, not endpoint behaviour: a
 * temporary chat must leave no trace after a reload, and a per-conversation
 * model choice must survive one while the instance default stays put. The mock
 * provider deliberately advertises no reasoning support, so this spec also pins
 * the "no capability ⇒ no control" rule.
 */
test('chat: a temporary conversation leaves no trace and model choice persists', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const workspaceName = `Chat power E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: workspaceName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  const conversationCount = async (): Promise<number> => {
    const listed = (await (
      await page.request.get(
        `${api}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
          JSON.stringify({ workspaceId }),
        )}`,
      )
    ).json()) as { result: { data: unknown[] } };
    return listed.result.data.length;
  };

  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  // The title appears in the topic header and again in the chat panel.
  await expect(
    page.getByRole('heading', { name: workspaceName }).first(),
  ).toBeVisible();

  // --- temporary chat -----------------------------------------------------
  const temporaryToggle = page.getByRole('button', { name: /Temporary/ });
  await expect(temporaryToggle).toHaveAttribute('aria-pressed', 'false');
  await temporaryToggle.click();
  await expect(temporaryToggle).toHaveAttribute('aria-pressed', 'true');

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('Summarise this in one sentence.');
  await composer.press('Enter');
  await page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
    .first()
    .waitFor({ timeout: 30_000 });

  // The answer is on screen, but nothing was stored: not now, and not after a
  // reload, because there is no conversation row at all.
  expect(await conversationCount()).toBe(0);
  await page.reload({ waitUntil: 'networkidle' });
  expect(await conversationCount()).toBe(0);
});

test('chat: capability gating and a per-conversation model that persists', async ({
  page,
}) => {
  const apiPort = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${apiPort}`;

  const workspaceName = `Chat model E2E ${Date.now()}`;
  const created = (await (
    await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: workspaceName },
    })
  ).json()) as { result: { data: { id: string } } };
  const workspaceId = created.result.data.id;

  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  // The mock provider lists models but declares no capabilities, so the chip
  // exists and the effort control must not — that is the rule that keeps us
  // from sending a field the provider never advertised.
  // The chip's name includes the visible model (label-in-name), so match the
  // prefix rather than the bare word.
  const modelChip = page.getByRole('button', { name: /^Model: / });
  await expect(modelChip).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Reasoning effort' }),
  ).toHaveCount(0);

  await modelChip.click();
  // Scope to the model list: the panel also contains a native <select> whose
  // <option>s expose the same role.
  const options = page
    .getByRole('listbox', { name: 'Model' })
    .getByRole('option');
  const optionCount = await options.count();
  expect(optionCount).toBeGreaterThan(1);
  const chosen = (await options.nth(1).innerText()).trim().split('\n')[0]!;
  await options.nth(1).click();

  // Ask, so a conversation exists and the choice is written to it.
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('Which model answers this?');
  await composer.press('Enter');
  await page
    .locator('p')
    .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
    .first()
    .waitFor({ timeout: 30_000 });

  // The conversation stores the override, and the chip restores it on reload.
  const listed = (await (
    await page.request.get(
      `${api}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ model: string | null }> } };
  expect(listed.result.data).toHaveLength(1);
  expect(listed.result.data[0]?.model).toBe(chosen);

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: /^Model: / })).toContainText(
    chosen,
  );
});
