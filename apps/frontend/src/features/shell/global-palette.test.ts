import { describe, expect, it } from 'vitest';

import {
  moveIndex,
  normalizePath,
  paletteItems,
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
