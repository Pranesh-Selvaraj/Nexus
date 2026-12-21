import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Automated accessibility checks on the main surfaces.
 *
 * The rule set is axe-core's default (WCAG 2 A/AA). These pages must have zero
 * violations: the shell (Home, Topics, Settings), a topic's Learn view and its
 * Practice dashboard. A new control that breaks contrast, loses its name or
 * nests a landmark fails here rather than in a screen reader.
 */
const PAGES = ['/', '/topics', '/notes', '/calendar', '/settings'] as const;
const THEMES = ['dark', 'light'] as const;

test('the shell pages have no accessibility violations in either theme', async ({
  page,
}) => {
  for (const theme of THEMES) {
    // The preference is read at boot, so set it and reload before the pass.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(
      (value) => localStorage.setItem('nexus.theme', value),
      theme,
    );
    for (const path of PAGES) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      expect(
        await page.evaluate(() => document.documentElement.dataset.theme),
      ).toBe(theme);
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations.map((v) => `${v.id} (${v.nodes.length})`),
        `violations on ${path} (${theme})`,
      ).toEqual([]);
    }
  }
});

test('the command palette has no accessibility violations', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await expect(palette).toBeVisible();
  await page.waitForTimeout(400);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id} (${v.nodes.length})`)).toEqual(
    [],
  );
});

test('the shortcut list has no accessibility violations', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('?');
  await expect(
    page.getByRole('dialog', { name: 'Keyboard shortcuts' }),
  ).toBeVisible();
  await page.waitForTimeout(300);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the shortcut list',
  ).toEqual([]);
});

test('a topic and its practice dashboard have no accessibility violations', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `A11y E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  for (const theme of THEMES) {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(
      (value) => localStorage.setItem('nexus.theme', value),
      theme,
    );
    for (const path of [`/topics/${topicId}`, `/topics/${topicId}/practice`]) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations.map((v) => `${v.id} (${v.nodes.length})`),
        `violations on ${path} (${theme})`,
      ).toEqual([]);
    }
  }
});

test('the evidence dock and the source pane have no accessibility violations', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `A11y chat E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `a11y-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from('Hybrid retrieval fuses two signals. '.repeat(20)),
  });
  await page
    .locator('li', { hasText: 'a11y-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  const citation = page.getByRole('button', { name: 'Open source 1' }).first();
  await expect(citation).toBeVisible({ timeout: 15_000 });
  await citation.click();
  const dock = page.getByRole('dialog', { name: 'Evidence', exact: true });
  await expect(dock).toBeVisible({ timeout: 15_000 });
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the evidence dock',
  ).toEqual([]);

  await dock
    .getByRole('button', { name: 'Open source', exact: true })
    .first()
    .click();
  // At 1280 the document opens in the docked reading pane (a region); on a
  // narrower screen the same body is the overlay dialog.
  await expect(
    page.getByRole('region', { name: 'Source', exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the source pane',
  ).toEqual([]);
});

test('the phone layout has no accessibility violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `A11y phone E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  for (const path of [
    '/',
    '/topics',
    '/settings',
    `/topics/${topicId}`,
    `/topics/${topicId}/practice`,
  ]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.map(
        (v) => `${v.id} (${v.nodes.length})`,
      ),
      `violations on ${path} at 390px`,
    ).toEqual([]);
  }

  // The phone drawer: the sidebar opens over the page.
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /open menu/i }).click();
  await page.waitForTimeout(400);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the phone sidebar',
  ).toEqual([]);
  await page.keyboard.press('Escape');

  // The evidence dock becomes a sheet on a phone.
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `a11y-phone-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from('Hybrid retrieval fuses two signals. '.repeat(20)),
  });
  await page
    .locator('li', { hasText: 'a11y-phone-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Open source 1' }).first().click();
  await expect(
    page.getByRole('dialog', { name: 'Evidence', exact: true }),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the phone evidence sheet',
  ).toEqual([]);
});

test('the quiz runner has no accessibility violations', async ({ page }) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `A11y quiz E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `a11y-quiz-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Nexus combines vector similarity with keyword search and schedules flashcards with FSRS. '.repeat(
        8,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'a11y-quiz-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });
  await page.getByRole('radio', { name: /Practice/ }).click();
  await page.getByRole('tab', { name: 'Quizzes' }).click();
  await page.getByLabel('Quiz document').selectOption({ index: 1 });
  await page.getByLabel('Short answer').check();
  await page.getByRole('button', { name: 'Generate', exact: true }).click();
  await expect(
    page.getByText('1. What does Nexus combine for retrieval?'),
  ).toBeVisible({ timeout: 30_000 });
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    'violations in the quiz runner',
  ).toEqual([]);
});

test('the wide layout has no accessibility violations', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `A11y wide E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;

  for (const path of [
    '/',
    '/topics',
    '/notes',
    '/calendar',
    '/settings',
    `/topics/${topicId}`,
    `/topics/${topicId}/practice`,
  ]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.map(
        (v) => `${v.id} (${v.nodes.length})`,
      ),
      `violations on ${path} at 1920px`,
    ).toEqual([]);
  }
});
