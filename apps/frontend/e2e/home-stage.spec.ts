import { expect, test } from '@playwright/test';

// Fresh device storage: the product's real default is the compact icon rail.
test.use({ storageState: { cookies: [], origins: [] } });

test('home stage: compact rail, centered lockup, one gesture reveals the dashboard', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Home stage E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;
  await page.request.post(`${api}/trpc/study.cards.generate`, {
    data: {
      workspaceId: topicId,
      text: 'Cells turn glucose into ATP through cellular respiration. '.repeat(
        3,
      ),
      count: 4,
    },
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'networkidle' });

  // The compact rail, the top Home tab and the big centered lockup.
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar).toBeVisible();
  expect((await sidebar.boundingBox())?.width).toBeLessThanOrEqual(60);
  await expect(
    page.getByRole('navigation', { name: 'Open pages' }).getByText('Home'),
  ).toBeVisible();
  await expect(page.locator('svg[aria-label="Nexus"]')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ }),
  ).toBeVisible();

  const scroller = page.locator('#home-dashboard').locator('..');
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
  const dashboardTop = await page
    .locator('#home-dashboard')
    .evaluate((el) => Math.round(el.getBoundingClientRect().top));
  expect(dashboardTop).toBeGreaterThanOrEqual(850);

  // One Down-arrow reveals the dashboard while the top tab stays in place.
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
    .toBeGreaterThan(300);
  const tabTop = await page
    .getByRole('navigation', { name: 'Open pages' })
    .evaluate((el) => Math.round(el.getBoundingClientRect().top));
  expect(tabTop).toBeGreaterThanOrEqual(0);
  expect(tabTop).toBeLessThanOrEqual(2);
  await expect(page.getByRole('region', { name: 'Today' })).toBeVisible();

  // One Up-arrow at the dashboard boundary returns to the Home hero.
  await page.keyboard.press('ArrowUp');
  await expect
    .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
    .toBeLessThan(5);

  // A single downward wheel tick at the top does the same after a reload,
  // and one upward wheel tick from the dashboard boundary goes back up.
  await page.reload({ waitUntil: 'networkidle' });
  await page.mouse.move(720, 500);
  await page.mouse.wheel(0, 8);
  await expect
    .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
    .toBeGreaterThan(300);
  await page.mouse.wheel(0, -8);
  await expect
    .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
    .toBeLessThan(5);

  // The top-bar action creates a topic from Home.
  await page
    .getByRole('main')
    .getByRole('button', { name: 'New topic' })
    .click();
  await expect(
    page.getByPlaceholder('e.g. Linear algebra, Art history, German B1'),
  ).toBeVisible();
});
