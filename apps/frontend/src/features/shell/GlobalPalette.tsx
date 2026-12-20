import { useEffect, useMemo, useRef, useState } from 'react';

import { trpc } from '../../platform/trpc';
import {
  moveIndex,
  paletteItems,
  type PaletteItem,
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

/**
 * ⌘K: one box for "take me there".
 *
 * Destinations first, then the topics this account can open, all filtered as
 * you type. It is deliberately not an AI feature: it answers "where is it?" in
 * one keystroke, and never performs a write.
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
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const topicList: PaletteTopic[] = useMemo(
    () =>
      (topics.data ?? []).map((topic) => ({ id: topic.id, name: topic.name })),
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
    setActiveIndex(0);
  }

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
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search Nexus"
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-popover shadow-2xl"
      >
        <div className="border-b border-line px-3 py-2">
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex(moveIndex(activeIndex, 1, items.length));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex(moveIndex(activeIndex, -1, items.length));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                choose(items[activeIndex]);
              }
            }}
            aria-label="Search Nexus"
            aria-controls="palette-results"
            aria-activedescendant={items[activeIndex]?.id}
            placeholder="Go to a topic, a page or an action…"
            className="w-full bg-transparent px-1 py-1.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600"
          />
        </div>

        {items.length === 0 && (
          <p
            role="status"
            className="px-4 py-6 text-center text-xs text-zinc-500"
          >
            Nothing matches “{query}”.
          </p>
        )}
        {/* A listbox may only contain options and groups: the group heading is
            aria-hidden and the group carries the label, so the option buttons
            are the listbox's real children. */}
        <div
          id="palette-results"
          role="listbox"
          aria-label="Palette results"
          className="max-h-[52vh] overflow-y-auto py-1"
        >
          {groups.map((group) => {
            const groupItems = items.filter((item) => item.kind === group.kind);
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
                      aria-selected={itemIndex === activeIndex}
                      onMouseEnter={() => setActiveIndex(itemIndex)}
                      onClick={() => choose(item)}
                      className={`flex w-full items-baseline justify-between gap-3 px-3 py-2 text-start transition-colors ${
                        itemIndex === activeIndex ? 'bg-surface-hover' : ''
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

        <p className="border-t border-line px-3 py-1.5 text-[10px] text-zinc-600">
          ↑↓ to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}
