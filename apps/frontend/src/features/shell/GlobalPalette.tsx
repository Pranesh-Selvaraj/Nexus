import { useEffect, useMemo, useRef, useState } from 'react';

import { trpc } from '../../platform/trpc';
import {
  matchesFilter,
  moveIndex,
  PALETTE_FILTERS,
  paletteItems,
  type PaletteFilter,
  type PaletteItem,
  type PaletteItemKind,
  type PaletteTopic,
} from './global-palette';
import { requestSource } from '../topics/source-intent';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Navigate to a real path (every surface has a URL). */
  onNavigate: (path: string) => void;
  onAction: (action: NonNullable<PaletteItem['action']>) => void;
}

const KIND_LABEL: Record<PaletteItemKind, string> = {
  page: 'Page',
  action: 'Action',
  topic: 'Topic',
  conversation: 'Chat',
  message: 'Message',
  source: 'Source',
  note: 'Note',
};

/**
 * ⌘K: one box for "take me there".
 *
 * Destinations first, then the topics this account can open, all filtered as
 * you type; a second pane previews the highlighted result — a topic's
 * description and counts, a conversation's latest answer, the passage a source
 * hit matched in. It is deliberately not an AI feature: it answers "where is
 * it?" in one keystroke, and never performs a write.
 */
export function GlobalPalette({ open, onClose, onNavigate, onAction }: Props) {
  const topics = trpc.workspace.list.useQuery(undefined, { enabled: open });
  const recent = trpc.chat.recent.useQuery(undefined, { enabled: open });
  // Body search runs only for a real query, and only while the palette is open.
  const [debounced, setDebounced] = useState('');
  const searchable = debounced.trim().length >= 2;
  const hits = trpc.chat.search.useQuery(
    { query: debounced.trim() },
    { enabled: open && searchable },
  );
  // Sources and notes across every readable topic, not just the open one.
  const globalHits = trpc.search.global.useQuery(
    { query: debounced.trim() },
    { enabled: open && searchable },
  );
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PaletteFilter>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const topicList: PaletteTopic[] = useMemo(
    () =>
      (topics.data ?? []).map((topic) => ({
        id: topic.id,
        name: topic.name,
        description: topic.description,
        kind: topic.kind,
        documentCount: topic.documentCount,
        role: topic.role,
      })),
    [topics.data],
  );
  const conversationList = useMemo(
    () =>
      (recent.data ?? []).map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        workspaceName: conversation.workspaceName,
        tags: conversation.tags ?? [],
      })),
    [recent.data],
  );
  const messageList = useMemo(
    () =>
      (hits.data ?? []).map((hit) => ({
        messageId: hit.messageId,
        conversationId: hit.conversationId,
        conversationTitle: hit.conversationTitle,
        workspaceName: hit.workspaceName,
        snippet: hit.snippet,
      })),
    [hits.data],
  );
  const items = useMemo(
    () =>
      paletteItems(topicList, query, {
        conversations: conversationList,
        messages: searchable ? messageList : [],
        sources: searchable ? (globalHits.data?.sources ?? []) : [],
        notes: searchable ? (globalHits.data?.notes ?? []) : [],
      }),
    [
      topicList,
      conversationList,
      messageList,
      globalHits.data,
      query,
      searchable,
    ],
  );
  const visibleItems = useMemo(
    () => items.filter((item) => matchesFilter(item, filter)),
    [items, filter],
  );

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setDebounced(query), 180);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    // Focus after paint so the dialog is in the layout when the caret lands.
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Reset per opening during render (the React-documented alternative to a
  // setState-in-effect): a fresh palette always starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setQuery('');
    setFilter('all');
    setActiveIndex(0);
  }
  // A narrower filter or a new query starts from the top result again.
  const listKey = `${filter}\u0000${query}`;
  const [prevListKey, setPrevListKey] = useState(listKey);
  if (prevListKey !== listKey) {
    setPrevListKey(listKey);
    setActiveIndex(0);
  }
  const active =
    visibleItems.length === 0
      ? 0
      : Math.min(activeIndex, visibleItems.length - 1);
  const selected = visibleItems[active];

  // Previewing a chat or message hit also fetches its last answer so the pane
  // shows what the conversation is about, not just its title.
  const previewConversationId =
    selected &&
    (selected.kind === 'conversation' || selected.kind === 'message') &&
    selected.path
      ? (selected.path.split('/')[2] ?? null)
      : null;
  const previewThread = trpc.chat.messages.useQuery(
    { conversationId: previewConversationId ?? '' },
    { enabled: open && previewConversationId !== null },
  );
  const lastAnswer = useMemo(() => {
    const list = previewThread.data ?? [];
    for (let index = list.length - 1; index >= 0; index -= 1) {
      const message = list[index]!;
      if (message.role === 'assistant' && message.content.trim()) {
        return message.content;
      }
    }
    return null;
  }, [previewThread.data]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function choose(item: PaletteItem | undefined) {
    if (!item) return;
    onClose();
    if (item.action) {
      onAction(item.action);
      return;
    }
    if (item.source) {
      // Open the topic and its reading pane at the document. The intent covers
      // a fresh mount; the event covers a topic that is already open.
      requestSource(item.source);
      window.dispatchEvent(
        new CustomEvent('nexus:open-source', { detail: item.source }),
      );
    }
    if (item.path) onNavigate(item.path);
  }

  const groups: { kind: PaletteItem['kind']; title: string }[] = [
    { kind: 'page', title: 'Go to' },
    { kind: 'action', title: 'Do' },
    { kind: 'topic', title: 'Topics' },
    { kind: 'conversation', title: 'Conversations' },
    { kind: 'message', title: 'In messages' },
    { kind: 'source', title: 'In sources' },
    { kind: 'note', title: 'In notes' },
  ];
  let offset = 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[8vh]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search Nexus"
        className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-line bg-popover shadow-float"
      >
        <div className="border-b border-line px-3 pb-2 pt-2.5">
          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className="h-4 w-4 shrink-0 text-zinc-500"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setActiveIndex(moveIndex(active, 1, visibleItems.length));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActiveIndex(moveIndex(active, -1, visibleItems.length));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  choose(selected);
                }
              }}
              aria-label="Search Nexus"
              aria-controls="palette-results"
              aria-activedescendant={selected?.id}
              placeholder="Search topics, pages, messages, sources and notes…"
              className="w-full bg-transparent px-1 py-2 text-[15px] text-zinc-100 outline-none placeholder:text-zinc-500"
            />
            <kbd className="hidden shrink-0 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline">
              esc
            </kbd>
          </div>
          <div
            role="group"
            aria-label="Filter results"
            className="mt-1.5 flex gap-0.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PALETTE_FILTERS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={filter === option.id}
                onClick={() => {
                  setFilter(option.id);
                  inputRef.current?.focus();
                }}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                  filter === option.id
                    ? 'bg-surface-hover text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {visibleItems.length === 0 && (
          <p
            role="status"
            className="px-4 py-6 text-center text-xs text-zinc-500"
          >
            Nothing matches “{query}”.
          </p>
        )}
        <div className="flex min-h-[280px] max-h-[52vh]">
          {/* A listbox may only contain options and groups: the group heading is
              aria-hidden and the group carries the label, so the option buttons
              are the listbox's real children. */}
          <div
            id="palette-results"
            role="listbox"
            aria-label="Palette results"
            className="w-full overflow-y-auto py-1 sm:w-[58%] sm:border-e sm:border-line"
          >
            {groups.map((group) => {
              const groupItems = visibleItems.filter(
                (item) => item.kind === group.kind,
              );
              if (groupItems.length === 0) return null;
              const start = offset;
              offset += groupItems.length;
              return (
                <div key={group.kind} role="group" aria-label={group.title}>
                  <p
                    aria-hidden
                    className="px-3 py-1 text-[10px] uppercase tracking-wider text-zinc-500"
                  >
                    {group.title}
                  </p>
                  {groupItems.map((item, index) => {
                    const itemIndex = start + index;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        id={item.id}
                        role="option"
                        aria-selected={itemIndex === active}
                        onMouseEnter={() => setActiveIndex(itemIndex)}
                        onClick={() => choose(item)}
                        className={`flex w-full items-baseline justify-between gap-3 px-3 py-2 text-start transition-colors ${
                          itemIndex === active ? 'bg-surface-hover' : ''
                        }`}
                      >
                        <span className="min-w-0 truncate text-[13px] text-zinc-200">
                          {item.label}
                        </span>
                        <span className="shrink-0 text-[11px] text-zinc-500">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div
            role="region"
            aria-label="Preview"
            className="hidden min-w-0 flex-1 overflow-y-auto p-4 sm:block"
          >
            {selected ? (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {KIND_LABEL[selected.kind]}
                </p>
                <p className="mt-1.5 break-words text-sm font-semibold text-zinc-100">
                  {selected.preview?.title ?? selected.label}
                </p>
                {selected.preview?.subtitle && (
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {selected.preview.subtitle}
                  </p>
                )}
                {selected.preview?.meta && selected.preview.meta.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selected.preview.meta.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full border border-line px-2 py-0.5 text-[10px] capitalize text-zinc-400"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                )}
                {selected.preview?.body && (
                  <p className="mt-3 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-zinc-400">
                    {selected.preview.body}
                  </p>
                )}
                {lastAnswer &&
                  (selected.kind === 'conversation' ||
                    selected.kind === 'message') && (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        Latest answer
                      </p>
                      <p className="mt-1.5 line-clamp-6 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-zinc-400">
                        {lastAnswer}
                      </p>
                    </div>
                  )}
                <p className="mt-4 text-[10px] text-zinc-600">
                  {selected.kind === 'page' || selected.kind === 'action'
                    ? 'Enter to run'
                    : 'Enter to open'}
                </p>
              </div>
            ) : (
              <p className="text-[12px] text-zinc-500">
                Nothing selected. Type to search again.
              </p>
            )}
          </div>
        </div>

        <p className="border-t border-line px-3 py-1.5 text-[10px] text-zinc-600">
          ↑↓ to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}
