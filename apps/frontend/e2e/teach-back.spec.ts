import { expect, test } from '@playwright/test';

/**
 * Milestone 2 — teach-back (issue #111).
 *
 * The learner explains a concept in their own words and gets grounded feedback
 * from the chosen evidence lane: covered points, gaps, misconceptions and
 * follow-up questions, all citing the retrieved sources. Gaps can become
 * flashcards, and an empty/lane-filtered topic is reported honestly instead of
 * graded against thin air.
 */
test('teach-back: grounded feedback, follow-ups and gap flashcards', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Teach-back E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `retrieval-notes-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. Reciprocal rank fusion combines the two ranked lists with a smoothing constant, so both signals contribute to one ranking. '.repeat(
        4,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'retrieval-notes-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  await page.goto(`/topics/${workspaceId}/practice/teachback`, {
    waitUntil: 'networkidle',
  });
  await expect(
    page.getByRole('heading', { name: 'Teach-back', exact: true }),
  ).toBeVisible();

  // Suggestions come from the ready sources; picking one fills the concept.
  const suggested = page
    .getByRole('button', { name: /Explain the main idea of/ })
    .first();
  await expect(suggested).toBeVisible({ timeout: 15_000 });
  await suggested.click();
  await expect(page.getByLabel('Concept to explain')).toHaveValue(
    /Explain the main idea of/,
  );

  await page
    .getByLabel('Concept to explain')
    .fill('How does hybrid retrieval work?');
  await page
    .getByLabel('Your explanation')
    .fill(
      'Hybrid retrieval combines vector similarity with keyword search to find passages.',
    );
  await page.getByRole('button', { name: 'Check my explanation' }).click();

  const result = page.getByRole('region', { name: 'Teach-back result' });
  await expect(result).toBeVisible({ timeout: 30_000 });
  await expect(result).toContainText('Teach-back feedback');
  await expect(result).toContainText('What you got right');
  await expect(result).toContainText(
    'Hybrid retrieval combines vector and keyword search',
  );
  await expect(result).toContainText('What is missing');
  await expect(result).toContainText('Reciprocal rank fusion');
  await expect(result).toContainText('Misconceptions to fix');
  await expect(result).toContainText('Keyword search alone is enough');
  // General knowledge is visibly separated from source-supported feedback.
  await expect(result).toContainText('Beyond your sources');
  await expect(result).toContainText('not supported by your topic sources');
  // Citations point at the numbered source list.
  const sources = result.getByRole('region', { name: 'Grading sources' });
  await expect(sources).toContainText('[1]');
  await expect(sources).toContainText('My source');

  // A follow-up question becomes the next concept and clears the explanation.
  await result
    .getByRole('button', {
      name: /How does reciprocal rank fusion combine/,
    })
    .click();
  await expect(page.getByLabel('Concept to explain')).toHaveValue(
    /How does reciprocal rank fusion combine/,
  );
  await expect(page.getByLabel('Your explanation')).toHaveValue('');

  // Two gaps + one misconception become three ordinary flashcards.
  await result
    .getByRole('button', { name: /Turn gaps into flashcards/ })
    .click();
  await expect(page.getByText(/Created 3 flashcards/)).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('tab', { name: 'Decks' }).click();
  await expect(
    page.getByRole('button', { name: /Study/ }).first(),
  ).toBeVisible();
  await expect(page.getByText(/3 cards/).first()).toBeVisible();
});

test('teach-back: empty topics and lane-isolated sources are reported honestly', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;

  // Empty topic: no sources means no grading and no model call.
  const empty = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Teach-back empty E2E ${Date.now()}` },
  });
  const emptyId = (await empty.json()).result.data.id;
  await page.goto(`/topics/${emptyId}/practice/teachback`, {
    waitUntil: 'networkidle',
  });
  await page.getByLabel('Concept to explain').fill('Explain photosynthesis');
  await page
    .getByLabel('Your explanation')
    .fill('Plants turn light into chemical energy.');
  await page.getByRole('button', { name: 'Check my explanation' }).click();
  const emptyResult = page.getByRole('region', { name: 'Teach-back result' });
  await expect(emptyResult).toContainText('Not enough evidence to grade that', {
    timeout: 15_000,
  });
  await expect(emptyResult).toContainText('No matching sources were found');

  // A topic with only a learner source: the Researched-only lane is empty, so
  // nothing from My sources leaks into the grade.
  const learner = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Teach-back lane E2E ${Date.now()}` },
  });
  const learnerId = (await learner.json()).result.data.id;
  await page.goto(`/topics/${learnerId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `photosynthesis-notes-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Photosynthesis converts light energy into chemical energy stored in sugars, using chlorophyll and releasing oxygen. '.repeat(
        5,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'photosynthesis-notes-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });
  await page.goto(`/topics/${learnerId}/practice/teachback`, {
    waitUntil: 'networkidle',
  });

  await page.getByLabel('Teach-back evidence lanes').selectOption('researched');
  await page.getByLabel('Concept to explain').fill('Explain photosynthesis');
  await page
    .getByLabel('Your explanation')
    .fill('Plants turn light into chemical energy using chlorophyll.');
  await page.getByRole('button', { name: 'Check my explanation' }).click();
  const laneResult = page.getByRole('region', { name: 'Teach-back result' });
  await expect(laneResult).toContainText('No Researched sources matched', {
    timeout: 15_000,
  });

  // Switching to My sources only grades against the learner's upload.
  await page.getByLabel('Teach-back evidence lanes').selectOption('learner');
  await page.getByRole('button', { name: 'Check my explanation' }).click();
  await expect(laneResult).toContainText('Teach-back feedback', {
    timeout: 30_000,
  });
});
