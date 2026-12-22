import { describe, expect, it } from 'vitest';

import {
  matchesFilter,
  moveIndex,
  normalizePath,
  paletteItems,
  PALETTE_FILTERS,
  PALETTE_PAGES,
  type PaletteTopic,
} from './global-palette';

const topics: PaletteTopic[] = [
  { id: 't1', name: 'Cell biology' },
  { id: 't2', name: 'Linear algebra' },
  { id: 't3', name: 'German B1' },
];

describe('paletteItems', () => {
  it('shows destinations and recent topics for an empty query', () => {
    const items = paletteItems(topics, '', { recentTopics: 2 });
    expect(items.filter((item) => item.kind === 'page')).toHaveLength(
      PALETTE_PAGES.filter((page) => page.kind === 'page').length,
    );
    expect(items.filter((item) => item.kind === 'topic')).toHaveLength(2);
  });

  it('always offers the connections status action', () => {
    expect(
      paletteItems([], '').some((item) => item.action === 'connections'),
    ).toBe(true);
  });

  it('offers new topic, study now and the shortcut list as actions', () => {
    const actions = paletteItems([], '').map((item) => item.action);
    expect(actions).toContain('new-topic');
    expect(actions).toContain('study-now');
    expect(actions).toContain('shortcuts');
  });

  it('matches topics by name, case-insensitively', () => {
    const items = paletteItems(topics, 'GERMAN');
    expect(items.map((item) => item.label)).toEqual(['German B1']);
  });

  it('matches pages by label or hint', () => {
    expect(paletteItems([], 'due').map((item) => item.label)).toEqual([
      'Calendar',
    ]);
    expect(paletteItems([], 'connections').map((item) => item.label)).toEqual([
      'Settings',
      'Connections status',
    ]);
  });

  it('returns nothing when nothing matches', () => {
    expect(paletteItems(topics, 'zzz')).toEqual([]);
  });
});

describe('conversations in the palette', () => {
  const conversations = [
    { id: 'c1', title: 'Photosynthesis questions', workspaceName: 'Biology' },
    { id: 'c2', title: 'Eigenvalue warm-up', workspaceName: 'Algebra' },
  ];

  it('offers recent conversations as destinations', () => {
    const items = paletteItems([], '', { conversations });
    const found = items.filter((item) => item.kind === 'conversation');
    expect(found.map((item) => item.path)).toEqual([
      '/conversations/c1',
      '/conversations/c2',
    ]);
  });

  it('matches a conversation by title or topic name', () => {
    expect(
      paletteItems([], 'photosynthesis', { conversations }).map(
        (item) => item.label,
      ),
    ).toEqual(['Photosynthesis questions']);
    expect(
      paletteItems([], 'algebra', { conversations }).map((item) => item.label),
    ).toEqual(['Eigenvalue warm-up']);
  });
});

describe('message hits', () => {
  const messages = [
    {
      messageId: 'm1',
      conversationId: 'c1',
      conversationTitle: 'Photosynthesis questions',
      workspaceName: 'Biology',
      snippet: 'chloroplasts convert light energy into chemical energy',
    },
  ];

  it('appears as a destination that opens its conversation', () => {
    const items = paletteItems([], 'chloroplasts', { messages });
    const hit = items.find((item) => item.kind === 'message');
    expect(hit?.path).toBe('/conversations/c1');
    expect(hit?.label).toContain('chloroplasts');
    expect(hit?.hint).toBe('Biology');
  });

  it('is not shown when the server returned none', () => {
    expect(
      paletteItems([], 'chloroplasts', { messages: [] }).some(
        (item) => item.kind === 'message',
      ),
    ).toBe(false);
  });
});

describe('source and note hits', () => {
  const sources = [
    {
      workspaceId: 'w1',
      workspaceName: 'Attention & Transformers',
      documentId: 'd1',
      chunkId: 'k1',
      title: 'attention-is-all-you-need.pdf',
      page: 3,
      snippet:
        'multi-head attention lets the model attend to several positions',
    },
  ];
  const notes = [
    {
      workspaceId: 'w2',
      workspaceName: 'German A2',
      noteId: 'n1',
      title: 'A2 phrases for the phone',
      snippet: 'Ich rufe dich später zurück',
    },
  ];

  it('a source hit carries the topic path and the document to open', () => {
    const items = paletteItems([], 'multi-head', { sources });
    const hit = items.find((item) => item.kind === 'source');
    expect(hit?.path).toBe('/topics/w1');
    expect(hit?.source).toEqual({
      workspaceId: 'w1',
      documentId: 'd1',
      page: 3,
    });
    expect(hit?.hint).toBe('Attention & Transformers · p. 3');
    expect(hit?.label).toContain('multi-head attention');
  });

  it('a note hit opens the topic on its notes tab', () => {
    const items = paletteItems([], 'phone', { notes });
    const hit = items.find((item) => item.kind === 'note');
    expect(hit?.path).toBe('/topics/w2/practice/notes');
    expect(hit?.label).toBe('A2 phrases for the phone');
    expect(hit?.hint).toBe('German A2 · note');
  });

  it('shows no hits for an empty query even if data is passed', () => {
    const items = paletteItems([], '', { sources, notes });
    expect(
      items.some((item) => item.kind === 'source' || item.kind === 'note'),
    ).toBe(false);
  });
});

describe('moveIndex', () => {
  it('wraps in both directions', () => {
    expect(moveIndex(0, 1, 3)).toBe(1);
    expect(moveIndex(2, 1, 3)).toBe(0);
    expect(moveIndex(0, -1, 3)).toBe(2);
  });

  it('is safe for an empty list', () => {
    expect(moveIndex(0, 1, 0)).toBe(0);
  });
});

describe('normalizePath', () => {
  it('treats trailing slashes and blanks as the same destination', () => {
    expect(normalizePath('/topics/')).toBe('/topics');
    expect(normalizePath('  ')).toBe('/');
    expect(normalizePath('/')).toBe('/');
  });
});

describe('palette filters and previews', () => {
  const richTopics: PaletteTopic[] = [
    {
      id: 't1',
      name: 'Attention & Transformers',
      description: 'How attention replaced recurrence.',
      kind: 'technology',
      documentCount: 4,
      role: 'owner',
    },
  ];

  it('builds a preview with description and counts for a topic', () => {
    const [topic] = paletteItems(richTopics, 'attention');
    expect(topic?.preview?.title).toBe('Attention & Transformers');
    expect(topic?.preview?.body).toBe('How attention replaced recurrence.');
    expect(topic?.preview?.meta).toEqual(['technology', '4 sources', 'owner']);
  });

  it('gives pages and actions a preview too', () => {
    const page = paletteItems([], 'calendar')[0];
    expect(page?.preview?.title).toBe('Calendar');
    expect(page?.preview?.subtitle).toBe('/calendar');
    expect(page?.preview?.body).toBeTruthy();
    const action = paletteItems([], 'connections')[1];
    expect(action?.preview?.subtitle).toBe('Action');
  });

  it('filters by kind group and nothing else', () => {
    const all = paletteItems(richTopics, '', {
      conversations: [
        {
          id: 'c1',
          title: 'A chat',
          workspaceName: 'Attention & Transformers',
        },
      ],
      sources: [
        {
          workspaceId: 't1',
          workspaceName: 'Attention & Transformers',
          documentId: 'd1',
          chunkId: 'k1',
          title: 'paper.pdf',
          page: 2,
          snippet: 'attention is all you need',
        },
      ],
      notes: [
        {
          workspaceId: 't1',
          workspaceName: 'Attention & Transformers',
          noteId: 'n1',
          title: 'My note',
          snippet: 'note body',
        },
      ],
    });
    // With a query, everything is drawn from the matching sets; filters narrow.
    const query = 'attention';
    const matching = paletteItems(richTopics, query, {
      conversations: [
        { id: 'c1', title: 'Attention chat', workspaceName: 'Attention' },
      ],
      sources: [
        {
          workspaceId: 't1',
          workspaceName: 'Attention',
          documentId: 'd1',
          chunkId: 'k1',
          title: 'paper.pdf',
          page: 2,
          snippet: 'attention is all you need',
        },
      ],
      notes: [
        {
          workspaceId: 't1',
          workspaceName: 'Attention',
          noteId: 'n1',
          title: 'Attention note',
          snippet: 'attention',
        },
      ],
    });
    const kinds = (filter: (typeof PALETTE_FILTERS)[number]['id']) => [
      ...new Set(
        matching.filter((i) => matchesFilter(i, filter)).map((i) => i.kind),
      ),
    ];
    expect(kinds('all')).toEqual(['topic', 'conversation', 'source', 'note']);
    expect(kinds('navigate')).toEqual([]);
    expect(kinds('topic')).toEqual(['topic']);
    expect(kinds('conversation')).toEqual(['conversation']);
    expect(kinds('source')).toEqual(['source']);
    expect(kinds('note')).toEqual(['note']);
    expect(all.length).toBeGreaterThan(0);
  });
});
