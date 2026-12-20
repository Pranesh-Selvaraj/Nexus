import { expect, test, type Page } from '@playwright/test';

/**
 * Collaboration is opt-in.
 *
 * With the feature off the app must not advertise what it cannot do: no Members
 * or Share button in a topic header, no "Members & sharing" in a topic's menu,
 * no "From other topics" rail section — and the API refuses the calls anyway, so
 * the hidden buttons are not the only guard. Turning it on in Settings makes all
 * of them appear; turning it off again retires live share links.
 *
 * The spec restores the switch at the end, because the rest of the suite uses
 * collaboration (the e2e stack also sets FEATURES_SHARING=true).
 */

async function setSharing(
  page: Page,
  port: string,
  value: 'true' | 'false',
): Promise<void> {
  const response = await page.request.post(
    `http://127.0.0.1:${port}/trpc/settings.update`,
    { data: { key: 'features.sharing', value } },
  );
  expect(response.ok()).toBeTruthy();
}

test('collaboration can be switched off and on from Settings', async ({
  page,
}) => {
  const port = process.env.E2E_API_PORT ?? '3000';
  const api = `http://127.0.0.1:${port}`;
  const topicName = `Opt-in E2E ${Date.now()}`;
  // The rest of the suite needs collaboration on, so a failure inside this spec
  // must still put the switch back: otherwise one failure cascades into every
  // spec that opens a members dialog or a shared-sources rail.
  try {
    const created = await page.request.post(`${api}/trpc/workspace.create`, {
      data: { name: topicName },
    });
    const topicId = (await created.json()).result.data.id;

    // 1. Off: the topic offers no collaboration controls. The header's
    //    actions menu hides Members and Share link.
    await setSharing(page, port, 'false');
    await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
    const headerMenu = async () => {
      await page
        .locator('#main-content')
        .getByRole('button', { name: `Actions for ${topicName}` })
        .click();
      return page.getByRole('menu', { name: `Actions for ${topicName}` });
    };
    const offMenu = await headerMenu();
    await expect(
      offMenu.getByRole('menuitem', { name: 'Members & sharing' }),
    ).toHaveCount(0);
    await expect(
      offMenu.getByRole('menuitem', { name: 'Share link…' }),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('region', { name: 'Shared sources' }),
    ).toHaveCount(0);

    // The rail's menu hides the entry too, rather than offering a refusal.
    const railRow = page
      .locator('aside')
      .getByRole('button')
      .filter({ hasText: topicName })
      .first();
    await railRow.hover();
    await page
      .locator('aside')
      .getByRole('button', { name: `Actions for ${topicName}`, exact: true })
      .click();
    const menu = page.getByRole('menu', { name: `Actions for ${topicName}` });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: 'Members & sharing' }),
    ).toHaveCount(0);
    await expect(
      menu.getByRole('menuitem', { name: 'Delete topic…' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // The server refuses as well: a hidden button is not a permission.
    const refused = await page.request.post(`${api}/trpc/share.create`, {
      data: { workspaceId: topicId, label: 'nope', expiresInDays: 7 },
    });
    expect(refused.ok()).toBeFalsy();
    const refusedMembers = await page.request.get(
      `${api}/trpc/members.list?input=${encodeURIComponent(JSON.stringify({ workspaceId: topicId }))}`,
    );
    expect(refusedMembers.ok()).toBeFalsy();

    // 2. Turn it on the way an owner would, from Settings. Settings opens on
    // Models & providers, so the section has to be picked first.
    await page.goto('/settings', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Access & integrations/ }).click();
    const toggle = page.getByRole('switch', {
      name: 'Collaboration & sharing',
    });
    await expect(toggle).toBeVisible({ timeout: 15_000 });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(/saved|Save changes/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // 3. On: the menu entries and the rail section come back.
    await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('region', { name: 'Shared sources' }),
    ).toBeVisible({ timeout: 15_000 });
    const onMenu = await headerMenu();
    await expect(
      onMenu.getByRole('menuitem', { name: 'Members & sharing' }),
    ).toBeVisible();
    await expect(
      onMenu.getByRole('menuitem', { name: 'Share link…' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    // 4. Off again: a live share link stops resolving.
    const link = await page.request.post(`${api}/trpc/share.create`, {
      data: { workspaceId: topicId, label: 'temporary', expiresInDays: 7 },
    });
    const token = (await link.json()).result.data.url.split('/share/')[1];
    await setSharing(page, port, 'false');
    const deadLink = await page.request.get(`${api}/api/share/${token}`);
    expect(deadLink.status()).toBe(404);
  } finally {
    // Leave the instance as the rest of the suite expects it.
    await setSharing(page, port, 'true');
  }
});
