import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * The learning surface, end to end:
 *
 *  - the composer opens a command palette with real, editable moves;
 *  - an answer's `[n]` markers are buttons that open the passages beside it,
 *    grouped per document with a stable number;
 *  - settings answers "is this connected?" per capability, with a probe that
 *    names the failing step instead of one opaque error.
 *
 * Against the deterministic mock provider, so the answer always cites [1].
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

async function addSource(page: Page, name: string): Promise<void> {
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Hybrid retrieval fuses vector similarity with keyword search. '.repeat(
        30,
      ),
    ),
  });
  const row = page.locator('li', { hasText: name }).last();
  await expect(row.getByText(/chunks? indexed/)).toBeVisible({
    timeout: 30_000,
  });
}

test('composer commands: / opens a palette and inserts an editable prompt', async ({
  page,
}) => {
  const workspaceId = await createTopic(page, `Commands E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.click();
  await composer.pressSequentially('/');

  const palette = page.getByRole('listbox', { name: 'Composer commands' });
  await expect(palette).toBeVisible();
  await expect(palette.getByRole('option')).toHaveCount(6);
  await expect(palette.getByRole('option').first()).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Arrow keys move the selection; Enter inserts the template into the
  // composer, where it stays editable rather than being sent straight away.
  await page.keyboard.press('ArrowDown');
  await expect(palette.getByRole('option').nth(1)).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(composer).toHaveValue(/Quiz me on this with 3 questions/);

  // Filtering narrows the list by name, label or description.
  await composer.fill('/cards');
  await expect(palette).toBeVisible();
  await expect(palette.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(palette).toBeHidden();
  await expect(composer).toHaveValue('/cards');
});

test('evidence: a citation opens the passages beside the answer', async ({
  page,
}) => {
  const workspaceId = await createTopic(page, `Evidence E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  const documentName = `evidence-${Date.now()}.txt`;
  await addSource(page, documentName);

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  // The `[1]` in the answer is a button, not inert text.
  const citation = page.getByRole('button', { name: 'Open source 1' }).first();
  await expect(citation).toBeVisible();
  await citation.click();

  // The panel opens as a right-hand drawer (wide) or a sheet (phone).
  const dock = page.getByRole('dialog', { name: 'Evidence', exact: true });
  await expect(dock).toBeVisible();
  // One heading per document, under the number the answer used.
  await expect(
    dock.getByRole('heading', { level: 3, name: /evidence-/ }),
  ).toBeVisible();
  await expect(dock.getByText(documentName).first()).toBeVisible();
  await expect(dock.getByText(/cited in the answer/)).toBeVisible();

  // A passage can become the next question, with the source quoted.
  await dock
    .getByRole('button', { name: 'Ask about this passage' })
    .first()
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Evidence', exact: true }),
  ).toHaveCount(0);
  await expect(composer).toHaveValue(/Explain this passage from/);
  await expect(composer).toBeFocused();

  // A second question in the same conversation keeps the document's number:
  // "source 1" still means the document the first answer cited.
  await composer.fill('And why does that matter?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .nth(1),
  ).toBeVisible({ timeout: 30_000 });
  const conversationId = await page.evaluate(() => {
    const match = /\/conversations\/([0-9a-f-]{36})/.exec(
      window.location.pathname,
    );
    return match?.[1] ?? null;
  });
  if (conversationId) {
    const messages = (await (
      await page.request.get(
        `${apiBase()}/trpc/chat.messages?input=${encodeURIComponent(
          JSON.stringify({ conversationId }),
        )}`,
      )
    ).json()) as {
      result: {
        data: Array<{
          role: string;
          sources: Array<{ citationNumber?: number }> | null;
        }>;
      };
    };
    const answers = messages.result.data.filter(
      (message) => message.role === 'assistant' && message.sources?.length,
    );
    expect(answers.length).toBeGreaterThanOrEqual(2);
    for (const answer of answers) {
      expect(
        answer.sources?.every((source) => source.citationNumber === 1),
      ).toBe(true);
    }
  } else {
    // Consultation of the stored numbers requires the conversation URL; the
    // topic view keeps it in state, so fall back to the drawer assertion.
    await page.getByRole('button', { name: 'Open source 1' }).nth(1).click();
    await expect(
      page.getByRole('dialog', { name: 'Evidence', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('dialog', { name: 'Evidence', exact: true })
      .getByRole('button', { name: 'Close evidence' })
      .click();
  }

  // The compact list under the answer stays, and opens the same dock.
  await page.getByRole('button', { name: 'Read the passages' }).first().click();
  await expect(
    page.getByRole('dialog', { name: 'Evidence', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Evidence', exact: true })
    .getByRole('button', { name: 'Close evidence' })
    .click();
  await expect(page.getByRole('region', { name: 'Evidence' })).toHaveCount(0);
});

test('settings: connections answer "is this connected?" per capability', async ({
  page,
}) => {
  await page.goto('/settings', { waitUntil: 'networkidle' });

  await expect(
    page.getByRole('heading', { name: 'Connections' }),
  ).toBeVisible();
  for (const label of [
    'Chat',
    'Embeddings',
    'Vision',
    'Dictation',
    'Read aloud',
  ]) {
    await expect(
      page.getByRole('button', { name: `Test ${label}`, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Manage ${label} connection` }),
    ).toBeVisible();
  }

  // Probing one role reports its steps; against the stub the chat connection
  // verifies end to end.
  await page.getByRole('button', { name: 'Test Chat', exact: true }).click();
  await expect(page.getByText('Endpoint reachable')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Model ".*" answered/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('Verified just now').first()).toBeVisible();
});

test('a citation can open the source document itself', async ({ page }) => {
  const workspaceId = await createTopic(page, `Source view E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  const documentName = `source-view-${Date.now()}.txt`;
  await addSource(page, documentName);

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('What does hybrid retrieval fuse?');
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Read the passages' }).first().click();
  const dock = page.getByRole('dialog', { name: 'Evidence', exact: true });
  await dock.getByRole('button', { name: 'Open source' }).first().click();

  // The document opens beside the chat (a region, not a modal), with its text
  // and page markers. A phone would get the overlay instead — see
  // source-pane.spec.ts, which covers both presentations.
  const viewer = page.getByRole('region', { name: 'Source', exact: true });
  await expect(viewer).toBeVisible({ timeout: 30_000 });
  await expect(
    viewer.getByRole('heading', { level: 2, name: documentName }),
  ).toBeVisible();
  await expect(viewer.getByText(/Page 1/)).toBeVisible();
  await expect(
    viewer.getByText(/Hybrid retrieval fuses vector similarity/).first(),
  ).toBeVisible();
  // A text source is served inline, so "Open original" is a real link to the
  // authenticated file route.
  await expect(
    viewer.getByRole('link', { name: 'Open original' }),
  ).toHaveAttribute('href', /^\/api\/documents\/[0-9a-f-]{36}\/file$/);

  await viewer.getByRole('button', { name: 'Close source' }).click();
  await expect(viewer).toHaveCount(0);
});
