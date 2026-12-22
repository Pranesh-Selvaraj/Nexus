/**
 * The global palette (⌘K / Ctrl-K): one box to go anywhere.
 *
 * It lists destinations, the topics this account can open and the actions that
 * make sense from anywhere. It is a *navigation* surface - it never changes data
 * - so it can be opened from any screen without risking work in progress.
 */

export interface PaletteTopic {
  id: string;
  name: string;
  description?: string | null;
  kind?: string;
  documentCount?: number;
  role?: string;
}

/** A conversation is a real destination: `/conversations/:id`. */
export interface PaletteConversation {
  id: string;
  title: string;
  workspaceName: string;
  /** Included in the hint so typing a tag finds its conversations. */
  tags?: readonly string[];
}

export type PaletteItemKind =
  'page' | 'topic' | 'conversation' | 'message' | 'source' | 'note' | 'action';

/**
 * What the preview pane shows for the selected result. Kept beside the item so
 * a hit carries its own context instead of the pane guessing from the label.
 */
export interface PalettePreview {
  title?: string;
  subtitle?: string;
  /** Chips: kind, source count, role, page, tags. */
  meta?: string[];
  body?: string;
}

export interface PaletteItem {
  id: string;
  kind: PaletteItemKind;
  label: string;
  /** Secondary text: route, topic count, or what the action does. */
  hint: string;
  preview?: PalettePreview;
  /** Where selecting it goes, for page/topic items. */
  path?: string;
  /** Action id for items the shell resolves itself. */
  action?:
    | 'new-topic'
    | 'focus-composer'
    | 'connections'
    | 'tags'
    | 'study-now'
    | 'shortcuts';
  /** A source hit opens the topic's reading pane at this document. */
  source?: { workspaceId: string; documentId: string; page: number | null };
}

/** Destinations always available, in the order the sidebar shows them. */
export const PALETTE_PAGES: readonly PaletteItem[] = [
  {
    id: 'page-home',
    kind: 'page',
    label: 'Home',
    hint: 'What to do next',
    path: '/',
  },
  {
    id: 'page-topics',
    kind: 'page',
    label: 'Topics',
    hint: 'Every topic you own or joined',
    path: '/topics',
  },
  {
    id: 'page-notes',
    kind: 'page',
    label: 'Notes',
    hint: 'Everything you wrote down',
    path: '/notes',
  },
  {
    id: 'page-calendar',
    kind: 'page',
    label: 'Calendar',
    hint: 'What is due, and what you reviewed',
    path: '/calendar',
  },
  {
    id: 'page-settings',
    kind: 'page',
    label: 'Settings',
    hint: 'Connections, retrieval, voice, appearance',
    path: '/settings',
  },
  {
    id: 'action-new-topic',
    kind: 'action',
    label: 'New topic',
    hint: 'Open the topics gallery with the create form ready',
    action: 'new-topic',
  },
  {
    id: 'action-study-now',
    kind: 'action',
    label: 'Study now',
    hint: 'Start the next review session',
    action: 'study-now',
  },
  {
    id: 'action-shortcuts',
    kind: 'action',
    label: 'Keyboard shortcuts',
    hint: 'Every shortcut in one place',
    action: 'shortcuts',
  },
  {
    id: 'action-tags',
    kind: 'action',
    label: 'Manage tags',
    hint: 'Rename or remove a conversation tag everywhere',
    action: 'tags',
  },
  {
    id: 'action-connections',
    kind: 'action',
    label: 'Connections status',
    hint: 'Which provider answers, indexes, reads and speaks',
    action: 'connections',
  },
];

/**
 * Items for a query: pages and actions first, then topics. An empty query shows
 * the destinations and the most recent topics, so opening the palette is itself
 * useful.
 */
export interface PaletteMessage {
  messageId: string;
  conversationId: string;
  conversationTitle: string;
  workspaceName: string;
  snippet: string;
}

/** A passage inside a source, returned by the server's cross-topic search. */
export interface PaletteSource {
  workspaceId: string;
  workspaceName: string;
  documentId: string;
  chunkId: string;
  title: string;
  page: number | null;
  snippet: string;
}

/** A note title or body match, returned by the server's cross-topic search. */
export interface PaletteNote {
  workspaceId: string;
  workspaceName: string;
  noteId: string;
  title: string;
  snippet: string;
}

export function paletteItems(
  topics: readonly PaletteTopic[],
  query: string,
  options: {
    recentTopics?: number;
    conversations?: readonly PaletteConversation[];
    messages?: readonly PaletteMessage[];
    sources?: readonly PaletteSource[];
    notes?: readonly PaletteNote[];
  } = {},
): PaletteItem[] {
  const needle = query.trim().toLowerCase();
  const topicItems: PaletteItem[] = topics.map((topic) => ({
    id: `topic-${topic.id}`,
    kind: 'topic',
    label: topic.name,
    hint: 'Open topic',
    path: `/topics/${topic.id}`,
    preview: {
      title: topic.name,
      meta: [
        ...(topic.kind ? [topic.kind] : []),
        ...(topic.documentCount !== undefined
          ? [
              `${topic.documentCount} source${topic.documentCount === 1 ? '' : 's'}`,
            ]
          : []),
        ...(topic.role ? [topic.role] : []),
      ],
      body: topic.description?.trim() || 'No description yet.',
    },
  }));
  const conversationItems: PaletteItem[] = (options.conversations ?? []).map(
    (conversation) => ({
      id: `conversation-${conversation.id}`,
      kind: 'conversation',
      label: conversation.title,
      hint: conversation.tags?.length
        ? `${conversation.workspaceName} · #${conversation.tags.join(' #')}`
        : conversation.workspaceName,
      path: `/conversations/${conversation.id}`,
      preview: {
        title: conversation.title,
        subtitle: conversation.workspaceName,
        meta: conversation.tags?.length
          ? conversation.tags.map((tag) => `#${tag}`)
          : undefined,
      },
    }),
  );

  const withPreview = (item: PaletteItem): PaletteItem =>
    item.preview
      ? item
      : {
          ...item,
          preview: {
            title: item.label,
            subtitle: item.kind === 'page' ? item.path : 'Action',
            body: item.hint,
          },
        };

  if (needle === '') {
    const limit = options.recentTopics ?? 5;
    return [
      ...PALETTE_PAGES.map(withPreview),
      ...topicItems.slice(0, limit),
      ...conversationItems.slice(0, limit),
    ];
  }

  const matches = (item: { label: string; hint: string }) =>
    `${item.label} ${item.hint}`.toLowerCase().includes(needle);

  // Message hits come from the server's full-text search, so they are shown as
  // returned rather than re-filtered here: the server already decided relevance.
  const messageItems: PaletteItem[] = (options.messages ?? []).map(
    (message) => ({
      id: `message-${message.messageId}`,
      kind: 'message',
      label: message.snippet || message.conversationTitle,
      hint: message.workspaceName,
      path: `/conversations/${message.conversationId}`,
      preview: {
        title: message.conversationTitle,
        subtitle: message.workspaceName,
        body: message.snippet,
      },
    }),
  );

  const sourceItems: PaletteItem[] = (options.sources ?? []).map((source) => ({
    id: `source-${source.chunkId}`,
    kind: 'source',
    label: source.snippet || source.title,
    hint:
      source.page == null
        ? source.workspaceName
        : `${source.workspaceName} · p. ${source.page}`,
    path: `/topics/${source.workspaceId}`,
    preview: {
      title: source.title,
      subtitle: source.workspaceName,
      meta: source.page == null ? undefined : [`page ${source.page}`],
      body: source.snippet,
    },
    source: {
      workspaceId: source.workspaceId,
      documentId: source.documentId,
      page: source.page,
    },
  }));
  const noteItems: PaletteItem[] = (options.notes ?? []).map((note) => ({
    id: `note-${note.noteId}`,
    kind: 'note',
    label: note.title,
    hint: `${note.workspaceName} · note`,
    path: `/topics/${note.workspaceId}/practice/notes`,
    preview: {
      title: note.title,
      subtitle: `${note.workspaceName} · note`,
      body: note.snippet,
    },
  }));

  return [
    ...PALETTE_PAGES.filter(matches).map(withPreview),
    ...topicItems.filter(matches),
    ...conversationItems.filter(matches),
    ...messageItems,
    ...sourceItems,
    ...noteItems,
  ];
}

/** Wrap-around movement for ↑/↓ in a list of `length` items. */
export function moveIndex(
  current: number,
  delta: 1 | -1,
  length: number,
): number {
  if (length <= 0) return 0;
  return (current + delta + length) % length;
}

/** Strip a trailing slash so `/topics/` and `/topics` compare equal. */
export function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === '') return '/';
  return trimmed.replace(/\/+$/, '') || '/';
}

/** Type filter in the palette header ("Everything" by default). */
export type PaletteFilter =
  'all' | 'navigate' | 'topic' | 'conversation' | 'message' | 'source' | 'note';

export const PALETTE_FILTERS: readonly { id: PaletteFilter; label: string }[] =
  [
    { id: 'all', label: 'Everything' },
    { id: 'navigate', label: 'Pages & actions' },
    { id: 'topic', label: 'Topics' },
    { id: 'conversation', label: 'Chats' },
    { id: 'message', label: 'Messages' },
    { id: 'source', label: 'Sources' },
    { id: 'note', label: 'Notes' },
  ];

export function matchesFilter(
  item: PaletteItem,
  filter: PaletteFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'navigate') {
    return item.kind === 'page' || item.kind === 'action';
  }
  return item.kind === filter;
}
