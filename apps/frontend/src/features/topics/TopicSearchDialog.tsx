import { useEffect, useState } from 'react';

import { trpc } from '../../platform/trpc';

/**
 * Search inside one topic: a term in its sources and its conversations.
 *
 * Sources open in the reading pane at the page the passage is on; a chat opens
 * as the conversation. Two characters minimum — one letter matches almost
 * everything and would just be noise.
 */
export function TopicSearchDialog({
  workspaceId,
  onClose,
  onOpenSource,
  onOpenConversation,
}: {
  workspaceId: string;
  onClose: () => void;
  onOpenSource: (documentId: string, page: number | null) => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const results = trpc.workspace.search.useQuery(
    { workspaceId, query: trimmed },
    { enabled: trimmed.length >= 2 },
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sources = results.data?.sources ?? [];
  const chats = results.data?.chats ?? [];
  const empty =
    trimmed.length >= 2 &&
    results.isSuccess &&
    sources.length === 0 &&
    chats.length === 0;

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
        aria-label="Search this topic"
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-popover shadow-float"
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search this topic"
            placeholder="Search sources and chats in this topic…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-600"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Close
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {trimmed.length < 2 && (
            <p className="px-2 py-3 text-[12px] text-zinc-500">
              Type at least two characters to search this topic's sources and
              chats.
            </p>
          )}
          {trimmed.length >= 2 && results.isLoading && (
            <p className="px-2 py-3 text-[12px] text-zinc-500">Searching…</p>
          )}
          {empty && (
            <p className="px-2 py-3 text-[12px] text-zinc-500">
              Nothing in this topic matches “{trimmed}”.
            </p>
          )}

          {sources.length > 0 && (
            <section aria-label="Sources">
              <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Sources
              </p>
              <ul className="space-y-1">
                {sources.map((hit) => (
                  <li key={hit.chunkId}>
                    <button
                      type="button"
                      onClick={() => onOpenSource(hit.documentId, hit.page)}
                      className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
                    >
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-200">
                          {hit.title}
                        </span>
                        {hit.page != null && (
                          <span className="shrink-0 text-[10px] text-zinc-500">
                            p. {hit.page}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                        {hit.snippet}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {chats.length > 0 && (
            <section aria-label="Chats" className="mt-2">
              <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Chats
              </p>
              <ul className="space-y-1">
                {chats.map((hit) => (
                  <li key={hit.conversationId}>
                    <button
                      type="button"
                      onClick={() => onOpenConversation(hit.conversationId)}
                      className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover"
                    >
                      <span className="block truncate text-[12px] font-medium text-zinc-200">
                        {hit.title}
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                        {hit.snippet}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
