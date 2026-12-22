import { expect, test } from '@playwright/test';

/**
 * Phase 15b — source scout and two evidence lanes.
 *
 * The web-search stub (tools/mock-search.ts) returns two readable local pages
 * plus one PDF candidate that the scout filters out. The spec proves:
 *  - a goal/level/timeframe proposal includes an outline, candidates and
 *    access/licensing notes;
 *  - nothing is ingested until the learner ticks a URL and presses Add, and
 *    only the ticked URL is added (labelled Researched);
 *  - the learner's own upload keeps the My source lane;
 *  - "My sources only" and "Researched only" are enforced in retrieval, and
 *    the evidence drawer names the lane for both.
 */
test('source scout proposes, approves and keeps both evidence lanes separate', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Research lanes E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  // A learner-supplied source (lane: My source).
  const learnerName = `learner-notes-${Date.now()}.txt`;
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: learnerName,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      [
        'Photosynthesis converts light energy into chemical energy stored in sugars.',
        'Chlorophyll inside chloroplasts absorbs light and oxygen is released.',
        'The Calvin cycle fixes carbon dioxide into glucose using energy carriers.',
      ]
        .join(' ')
        .repeat(12),
    ),
  });
  const documents = page.getByRole('list', { name: 'Documents' });
  const learnerRow = documents
    .getByRole('listitem')
    .filter({ hasText: learnerName })
    .first();
  await expect(learnerRow).toBeVisible({ timeout: 30_000 });
  await expect(
    learnerRow.getByText('My source', { exact: true }),
  ).toBeVisible();
  await expect(learnerRow.getByText(/chunks? indexed/)).toBeVisible({
    timeout: 30_000,
  });

  // --- propose research -------------------------------------------------
  await page.locator('summary').filter({ hasText: 'Research sources' }).click();
  await page
    .getByLabel('Research goal')
    .fill('How photosynthesis converts light energy');
  await page.getByLabel('Research level').fill('beginner');
  await page.getByLabel('Research timeframe').fill('2 weeks');
  await page.getByRole('button', { name: 'Propose sources' }).click();

  const proposal = page.getByRole('article', {
    name: /Research proposal: How photosynthesis/,
  });
  await expect(proposal).toBeVisible({ timeout: 20_000 });
  await proposal.getByText(/^Outline \(/).click();
  await expect(proposal).toContainText('Core ideas');
  await proposal.getByText(/Access, licensing/).click();
  await expect(proposal).toContainText(
    /Nothing is ingested without your approval/,
  );

  // Two readable candidates proposed; the PDF was filtered out.
  const candidates = proposal.locator('li[data-lane="researched"]');
  await expect(candidates).toHaveCount(2);
  await expect(proposal).toContainText('Researched Photosynthesis Primer');
  await expect(proposal).toContainText('check the publisher');
  await expect(proposal).not.toContainText('whitepaper.pdf');

  // Nothing was ingested by proposing or by ticking a box.
  const researchedTitle = 'Researched Photosynthesis Primer';
  await expect(
    documents.getByRole('listitem').filter({ hasText: researchedTitle }),
  ).toHaveCount(0);
  await proposal.getByLabel('Choose Researched Photosynthesis Primer').check();
  await expect(
    documents.getByRole('listitem').filter({ hasText: researchedTitle }),
  ).toHaveCount(0);

  // Approving adds only the selected URL, labelled Researched.
  await proposal.getByRole('button', { name: 'Add selected (1)' }).click();
  await expect(proposal).toContainText('Added to Researched', {
    timeout: 30_000,
  });
  const researchedRow = documents
    .getByRole('listitem')
    .filter({ hasText: researchedTitle })
    .first();
  await expect(researchedRow).toBeVisible({ timeout: 30_000 });
  await expect(
    researchedRow.getByText('Researched', { exact: true }).first(),
  ).toBeVisible();
  await expect(researchedRow.getByText(/chunks? indexed/)).toBeVisible({
    timeout: 30_000,
  });
  // The unticked candidate was not ingested.
  await expect(
    documents
      .getByRole('listitem')
      .filter({ hasText: 'Researched Attention Guide' }),
  ).toHaveCount(0);

  // --- chat: My sources only --------------------------------------------
  const lanes = page.getByLabel('Evidence lanes');
  await expect(lanes).toBeVisible();
  await lanes.selectOption('learner');
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('How does photosynthesis convert light energy?');
  await composer.press('Enter');

  const passagesButtons = page.getByRole('button', {
    name: 'Read the passages',
  });
  await expect(passagesButtons).toHaveCount(1, { timeout: 30_000 });
  await passagesButtons.last().click();
  const evidence = page.getByRole('dialog', { name: 'Evidence' });
  await expect(evidence).toBeVisible();
  await expect(evidence).toContainText(learnerName);
  await expect(evidence.locator('[data-lane="learner"]').first()).toBeVisible();
  await expect(evidence).not.toContainText(researchedTitle);
  await expect(evidence).not.toContainText('Researched Attention Guide');
  await evidence.getByRole('button', { name: 'Close evidence' }).click();

  // --- chat: Researched only --------------------------------------------
  await lanes.selectOption('researched');
  await composer.fill('How does photosynthesis convert light energy?');
  await composer.press('Enter');
  await expect(passagesButtons).toHaveCount(2, { timeout: 30_000 });
  await passagesButtons.last().click();
  await expect(
    evidence.getByRole('heading', { name: researchedTitle }),
  ).toBeVisible();
  await expect(
    evidence.locator('[data-lane="researched"]').first(),
  ).toBeVisible();
  await expect(evidence).not.toContainText(learnerName);
  await evidence.getByRole('button', { name: 'Close evidence' }).click();

  // --- chat: All sources sees both lanes --------------------------------
  await lanes.selectOption('all');
  await composer.fill('How does photosynthesis convert light energy?');
  await composer.press('Enter');
  await expect(passagesButtons).toHaveCount(3, { timeout: 30_000 });
  await passagesButtons.last().click();
  await expect(evidence).toContainText(learnerName);
  await expect(evidence).toContainText(researchedTitle);
});

test('a research proposal can be dismissed without adding anything', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Research dismiss E2E ${Date.now()}` },
  });
  const workspaceId = (await created.json()).result.data.id;
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('summary').filter({ hasText: 'Research sources' }).click();
  await page.getByLabel('Research goal').fill('A subject I will not pursue');
  await page.getByRole('button', { name: 'Propose sources' }).click();
  const proposal = page.getByRole('article', {
    name: /Research proposal: A subject I will not pursue/,
  });
  await expect(proposal).toBeVisible({ timeout: 20_000 });

  await proposal.getByRole('button', { name: 'Dismiss' }).click();
  await expect(proposal).toContainText('dismissed');
  await expect(
    page
      .getByRole('list', { name: 'Documents' })
      .getByRole('listitem')
      .filter({ hasText: 'Researched Photosynthesis Primer' }),
  ).toHaveCount(0);
});
