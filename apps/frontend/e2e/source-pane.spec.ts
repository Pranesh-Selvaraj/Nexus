import { expect, test } from '@playwright/test';

/**
 * Reading a source beside the chat.
 *
 * The document opens in the sources column's place, so the conversation keeps its
 * width and the source is readable at the same time. On a phone there is no room
 * for two columns, so the same document falls back to the overlay — and the
 * choice is remembered per device (docked is the default).
 */

test('a source opens beside the chat, and falls back to the overlay on a phone', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const created = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Source pane E2E ${Date.now()}` },
  });
  const topicId = (await created.json()).result.data.id;
  const documentName = `pane-${Date.now()}.txt`;

  await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: documentName,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Plate tectonics moves continents about as fast as fingernails grow. '.repeat(
        12,
      ),
    ),
  });
  await page
    .locator('li', { hasText: documentName })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  // The rail row reads the document; the pane takes the column's place.
  await page.getByRole('button', { name: `Read ${documentName}` }).click();
  // `exact` matters: the shared-sources rail is a region too, and its name
  // contains "Source".
  const pane = page.getByRole('region', { name: 'Source', exact: true });
  await expect(pane).toBeVisible();
  await expect(pane.getByRole('heading', { level: 2 })).toHaveText(
    documentName,
  );
  await expect(
    pane.getByText(/Plate tectonics moves continents/).first(),
  ).toBeVisible();
  // The source list steps aside so the chat keeps its width. It is hidden, not
  // removed — `hidden` beats `flex` on the column — so assert on visibility.
  const sourcesColumn = page.locator('aside').filter({ hasText: 'DOCUMENTS' });
  await expect(sourcesColumn).toBeHidden();

  // Overlay is the other presentation, and the choice sticks while it is open.
  await pane.getByRole('button', { name: 'Overlay' }).click();
  const overlay = page.getByRole('dialog', { name: documentName });
  await expect(overlay).toBeVisible();
  await expect(pane).toHaveCount(0);

  await overlay.getByRole('button', { name: 'Dock' }).click();
  await expect(pane).toBeVisible();
  await expect(overlay).toHaveCount(0);

  await pane.getByRole('button', { name: 'Close source' }).click();
  await expect(pane).toHaveCount(0);
  await expect(sourcesColumn).toBeVisible();

  // A phone has no room for two columns: the docked pane becomes the overlay.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: `Read ${documentName}` }).click();
  await expect(page.getByRole('dialog', { name: documentName })).toBeVisible({
    timeout: 10_000,
  });
  // The docked pane is still in the DOM (it is the wide-screen layout), so
  // assert that it is hidden rather than absent.
  await expect(
    page.getByRole('region', { name: 'Source', exact: true }),
  ).toBeHidden();
});
