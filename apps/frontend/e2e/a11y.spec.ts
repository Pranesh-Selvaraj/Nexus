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

test('the shell pages have no accessibility violations', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.map((v) => `${v.id} (${v.nodes.length})`),
      `violations on ${path}`,
    ).toEqual([]);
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

  for (const path of [`/topics/${topicId}`, `/topics/${topicId}/practice`]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.map((v) => `${v.id} (${v.nodes.length})`),
      `violations on ${path}`,
    ).toEqual([]);
  }
});
