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
const PAGES = ['/', '/topics', '/settings'] as const;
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
