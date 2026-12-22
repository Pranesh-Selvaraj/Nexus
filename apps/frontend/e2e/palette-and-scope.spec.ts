import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Two ways to get to the right place:
 *
 *  - ⌘K / Ctrl-K finds any destination or topic in one box;
 *  - `@` in the composer scopes a question to the sources you name, so the
 *    answer cannot quietly be drawn from a document you did not ask about.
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

async function addSource(
  page: Page,
  name: string,
  body: string,
): Promise<void> {
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(body.repeat(20)),
  });
  const row = page.locator('li', { hasText: name }).last();
  await expect(row.getByText(/chunks? indexed/)).toBeVisible({
    timeout: 30_000,
  });
}

async function ask(page: Page, question: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill(question);
  await composer.press('Enter');
  await expect(
    page
      .locator('p')
      .filter({ hasText: 'Stub answer: Nexus is a retrieval-augmented' })
      .last(),
  ).toBeVisible({ timeout: 30_000 });
}

test('command palette: Ctrl-K finds a page, a topic and the connection status', async ({
  page,
}) => {
  const topicName = `Palette E2E ${Date.now()}`;
  const workspaceId = await createTopic(page, topicName);
  await page.goto('/', { waitUntil: 'networkidle' });

  // The shortcut is registered in the shared table, so it works anywhere.
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await expect(palette).toBeVisible();
  const search = page.getByRole('textbox', { name: 'Search Nexus' });
  await expect(search).toBeFocused();

  // Pages are found by label and by what they do.
  await search.fill('due');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await search.fill(topicName);
  await expect(palette.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}$`));

  // An action, not a destination: connections live in Settings.
  await page.keyboard.press('Control+k');
  await search.fill('connections status');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(
    page.getByRole('heading', { name: 'Connections' }),
  ).toBeVisible();
});

test('composer @-mention scopes the answer to the named source', async ({
  page,
}) => {
  const workspaceId = await createTopic(page, `Scope E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });

  const biology = `photosynthesis-${Date.now()}.txt`;
  const algebra = `eigenvalues-${Date.now()}.txt`;
  await addSource(
    page,
    biology,
    'Photosynthesis stores light energy as chemical energy in chloroplasts. ',
  );
  await addSource(
    page,
    algebra,
    'Eigenvalues and eigenvectors describe how a linear transformation stretches space. ',
  );

  // Ask about the algebra source with no scope: it is retrieved by keyword.
  await ask(page, 'What are eigenvalues?');
  const firstAnswer = await lastAnswerSources(page, workspaceId);
  expect(firstAnswer.some((title) => title === algebra)).toBe(true);

  // Now scope the same question to the biology source. Anything returned must
  // come from that source, even though the question matches the other one.
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.click();
  await composer.fill('');
  await composer.pressSequentially('@photo');
  const mentions = page.getByRole('listbox', { name: 'Scope to a source' });
  await expect(mentions).toBeVisible();
  await expect(mentions.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');

  // The chip states the scope and the mention token is gone from the text.
  await expect(page.getByText(`Only “${biology}”`)).toBeVisible();
  await expect(composer).toHaveValue('');

  await composer.fill('What are eigenvalues?');
  await composer.press('Enter');
  // Wait for the *second* stored answer, then assert on it: the check is about
  // what retrieval returned for the scoped turn, not about the live bubble.
  await expect
    .poll(async () => (await allAnswersSources(page, workspaceId)).length, {
      timeout: 30_000,
    })
    .toBe(2);
  const scopedSources = await lastAnswerSources(page, workspaceId);
  expect(scopedSources.length).toBeGreaterThan(0);
  expect(scopedSources.every((title) => title === biology)).toBe(true);

  // A scoped question about a short source is answered from the whole document:
  // one source, marked as full text, and no retrieval candidates.
  const stored = await lastAnswerDetail(page, workspaceId);
  expect(stored.sources[0]?.fullText).toBe(true);
  expect(stored.sources[0]?.content.length).toBeGreaterThan(
    'Photosynthesis stores light energy as chemical energy in chloroplasts. '.repeat(
      20,
    ).length * 0.8,
  );

  // Above the cutoff the same question falls back to retrieval passages.
  await page.request.post(`${apiBase()}/trpc/settings.update`, {
    data: { key: 'rag.fullTextMaxChars', value: '10' },
  });
  await composer.fill('What are eigenvalues?');
  await composer.press('Enter');
  await expect
    .poll(async () => (await allAnswersSources(page, workspaceId)).length, {
      timeout: 30_000,
    })
    .toBe(3);
  const retrievalOnly = await lastAnswerDetail(page, workspaceId);
  expect(retrievalOnly.sources.every((source) => !source.fullText)).toBe(true);
  await page.request.post(`${apiBase()}/trpc/settings.update`, {
    data: { key: 'rag.fullTextMaxChars', value: '' },
  });

  // Removing the chip returns the question to the whole topic.
  await page
    .getByRole('button', { name: `Stop scoping to ${biology}` })
    .click();
  // With no scope left the scope row disappears: the composer is back to the
  // whole topic, which is the default state and needs no label.
  await expect(page.getByText(`Only “${biology}”`)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: `Stop scoping to ${biology}` }),
  ).toHaveCount(0);
});

/** The last stored answer's sources, with the fields the full-text check needs. */
async function lastAnswerDetail(
  page: Page,
  topicId: string,
): Promise<{
  sources: Array<{ title: string; fullText?: boolean; content: string }>;
}> {
  const conversations = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId: topicId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string }> } };
  const conversationId = conversations.result.data[0]?.id;
  if (!conversationId) return { sources: [] };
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
        sources: Array<{
          title: string;
          fullText?: boolean;
          content: string;
        }> | null;
      }>;
    };
  };
  const answers = messages.result.data.filter(
    (message) =>
      message.role === 'assistant' && (message.sources ?? []).length > 0,
  );
  return { sources: answers.at(-1)?.sources ?? [] };
}

/** Source titles of every stored answer in a topic, oldest first. */
async function allAnswersSources(
  page: Page,
  topicId: string,
): Promise<string[][]> {
  const conversations = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId: topicId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string }> } };
  const conversationId = conversations.result.data[0]?.id;
  if (!conversationId) return [];
  const messages = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.messages?input=${encodeURIComponent(
        JSON.stringify({ conversationId }),
      )}`,
    )
  ).json()) as {
    result: {
      data: Array<{ role: string; sources: Array<{ title: string }> | null }>;
    };
  };
  return messages.result.data
    .filter(
      (message) =>
        message.role === 'assistant' && (message.sources ?? []).length > 0,
    )
    .map((message) => (message.sources ?? []).map((source) => source.title));
}

/** Source titles of the most recent stored answer in one topic. */
async function lastAnswerSources(
  page: Page,
  topicId: string,
): Promise<string[]> {
  const conversations = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
        JSON.stringify({ workspaceId: topicId }),
      )}`,
    )
  ).json()) as { result: { data: Array<{ id: string }> } };
  const conversationId = conversations.result.data[0]?.id;
  if (!conversationId) return [];

  const messages = (await (
    await page.request.get(
      `${apiBase()}/trpc/chat.messages?input=${encodeURIComponent(
        JSON.stringify({ conversationId }),
      )}`,
    )
  ).json()) as {
    result: {
      data: Array<{ role: string; sources: Array<{ title: string }> | null }>;
    };
  };
  const answers = messages.result.data.filter(
    (message) =>
      message.role === 'assistant' && (message.sources ?? []).length > 0,
  );
  return (answers.at(-1)?.sources ?? []).map((source) => source.title);
}

test('mod+K finds a phrase inside a past answer and opens its conversation', async ({
  page,
}) => {
  const api = apiBase();
  const workspaceId = await createTopic(page, `Search E2E ${Date.now()}`);
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `search-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Chloroplasts convert light energy into chemical energy during photosynthesis. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'search-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('How do chloroplasts store energy?');
  await composer.press('Enter');
  await expect
    .poll(
      async () => {
        const conversations = (await (
          await page.request.get(
            `${api}/trpc/chat.listByWorkspace?input=${encodeURIComponent(
              JSON.stringify({ workspaceId }),
            )}`,
          )
        ).json()) as { result: { data: Array<{ id: string }> } };
        const id = conversations.result.data[0]?.id;
        if (!id) return 0;
        const messages = (await (
          await page.request.get(
            `${api}/trpc/chat.messages?input=${encodeURIComponent(
              JSON.stringify({ conversationId: id }),
            )}`,
          )
        ).json()) as { result: { data: unknown[] } };
        return messages.result.data.length;
      },
      { timeout: 30_000 },
    )
    .toBe(2);

  // The search itself is what the palette calls.
  const hits = (await (
    await page.request.get(
      `${api}/trpc/chat.search?input=${encodeURIComponent(
        JSON.stringify({ query: 'chloroplasts' }),
      )}`,
    )
  ).json()) as {
    result: { data: Array<{ conversationId: string; snippet: string }> };
  };
  expect(hits.result.data.length).toBeGreaterThan(0);
  const hit = hits.result.data[0]!;
  expect(hit.snippet.toLowerCase()).toContain('chloroplasts');

  // …and the palette renders it under "In messages" and opens that conversation.
  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Search Nexus' });
  await search.fill('chloroplasts');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await expect(palette.getByText('In messages')).toBeVisible({
    timeout: 10_000,
  });
  const option = palette
    .getByRole('option')
    .filter({ hasText: /chloroplasts/i })
    .first();
  await expect(option).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    new RegExp(`/conversations/${hit.conversationId}$`),
  );
});

test('mod+K finds a phrase inside a source and opens the reading pane', async ({
  page,
}) => {
  const workspaceId = await createTopic(
    page,
    `Source search E2E ${Date.now()}`,
  );
  await page.goto(`/topics/${workspaceId}`, { waitUntil: 'networkidle' });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({
    name: `photosynthesis-${Date.now()}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(
      'Chloroplasts convert light energy into chemical energy during photosynthesis. '.repeat(
        20,
      ),
    ),
  });
  await page
    .locator('li', { hasText: 'photosynthesis-' })
    .last()
    .getByText(/chunks? indexed/)
    .waitFor({ timeout: 30_000 });

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await page
    .getByRole('textbox', { name: 'Search Nexus' })
    .fill('chloroplasts');
  const sources = palette.getByRole('group', { name: 'In sources' });
  await expect(sources.getByRole('option').first()).toBeVisible({
    timeout: 10_000,
  });
  await sources.getByRole('option').first().click();

  // The topic opens with the source pane already on the matched document.
  await expect(page).toHaveURL(new RegExp(`/topics/${workspaceId}$`));
  await expect(
    page.getByRole('region', { name: 'Source', exact: true }),
  ).toContainText('Chloroplasts', { timeout: 10_000 });
});

test('? opens the shortcut list and the palette offers New topic', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Show this list');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Search Nexus' }).fill('new topic');
  await page
    .getByRole('option', { name: /New topic/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/topics$/);
  await expect(page.getByPlaceholder(/Linear algebra/)).toBeVisible();
});

test('mod+K previews the selected result and filters by kind', async ({
  page,
}) => {
  const api = apiBase();
  const name = `Palette preview E2E ${Date.now()}`;
  await page.request.post(`${api}/trpc/workspace.create`, {
    data: {
      name,
      description: 'A topic made to be previewed',
      kind: 'science',
    },
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search Nexus' });
  await page.getByRole('textbox', { name: 'Search Nexus' }).fill(name);
  const option = palette.getByRole('option').filter({ hasText: name }).first();
  await expect(option).toBeVisible();

  // The right pane previews the highlighted result.
  const preview = palette.getByRole('region', { name: 'Preview' });
  await expect(preview).toContainText(name);
  await expect(preview).toContainText('A topic made to be previewed');
  await expect(preview).toContainText('science');

  // Filters narrow the results to one kind; an empty kind says so.
  const filters = palette.getByRole('group', { name: 'Filter results' });
  await filters.getByRole('button', { name: 'Notes', exact: true }).click();
  await expect(palette.getByRole('option')).toHaveCount(0);
  await expect(palette.getByRole('status')).toBeVisible();
  await filters.getByRole('button', { name: 'Topics', exact: true }).click();
  await expect(option).toBeVisible();
  // Typing still works after clicking a filter: focus returns to the field.
  await expect(
    page.getByRole('textbox', { name: 'Search Nexus' }),
  ).toBeFocused();
});
