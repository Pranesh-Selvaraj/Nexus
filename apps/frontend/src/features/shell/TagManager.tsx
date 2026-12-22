import { useEffect, useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * Manage conversation tags in one place.
 *
 * Tags are values on conversations, not rows in a table, so renaming one is a
 * rewrite of every conversation that carries it. This dialog makes that visible
 * — each row says how many conversations it touches — and offers the two things
 * a value-based tag needs: rename (merging into an existing tag is allowed and
 * expected) and removal across every conversation.
 */
export function TagManager({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const tags = trpc.chat.tags.useQuery(undefined);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const rename = trpc.chat.renameTag.useMutation({
    onSuccess: ({ changed }, variables) => {
      setEditing(null);
      // Every chat query can carry tags (the header reads the conversation list,
      // the rail reads recent chats), so invalidate the namespace rather than
      // guessing which query the open view is holding.
      void utils.chat.invalidate();
      toast.push({
        kind: 'success',
        message: variables.to
          ? `Renamed to “${variables.to}” on ${changed} conversation${changed === 1 ? '' : 's'}`
          : `Removed from ${changed} conversation${changed === 1 ? '' : 's'}`,
      });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const items = tags.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage tags"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-popover shadow-float"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[14px] font-semibold text-zinc-100">Tags</h2>
            <p className="text-[11px] text-zinc-500">
              Rename a tag everywhere, or remove it. Removing never deletes a
              conversation.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Close
          </button>
        </div>

        <ul
          aria-label="Tags"
          className="max-h-[50vh] divide-y divide-line overflow-y-auto"
        >
          {items.map((item) => (
            <li key={item.tag} className="px-4 py-2.5">
              {editing === item.tag ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const next = draft.trim();
                    if (next === '' || next === item.tag) {
                      setEditing(null);
                      return;
                    }
                    rename.mutate({ from: item.tag, to: next });
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    autoFocus
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label={`Rename ${item.tag}`}
                    className="min-w-0 flex-1 rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
                  />
                  <button
                    type="submit"
                    disabled={rename.isPending}
                    className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-200">
                    #{item.tag}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                    {item.conversations}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(item.tag);
                      setDraft(item.tag);
                    }}
                    className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => rename.mutate({ from: item.tag, to: null })}
                    className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
          {items.length === 0 && (
            <li className="px-4 py-6 text-[11px] leading-relaxed text-zinc-500">
              No tags yet. Tag a conversation from the header of an open chat,
              then come back to rename or merge them here.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
