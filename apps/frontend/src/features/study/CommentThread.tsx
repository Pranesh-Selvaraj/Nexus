import { useState } from 'react';

import type { CommentTargetKind } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

interface Props {
  workspaceId: string;
  targetKind: CommentTargetKind;
  targetId: string;
}

/**
 * Comment thread for one note or highlight (issue #102). Members see each
 * other's comments with author and time; the author can edit or delete their
 * own, and the owner can remove any comment for moderation.
 */
export function CommentThread({ workspaceId, targetKind, targetId }: Props) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(
    null,
  );

  const comments = trpc.comments.list.useQuery({
    workspaceId,
    targetKind,
    targetId,
  });

  const invalidate = () => {
    void utils.comments.list.invalidate({ workspaceId, targetKind, targetId });
    void utils.notes.notes.list.invalidate({ workspaceId });
    void utils.notes.highlights.list.invalidate({ workspaceId });
  };

  const create = trpc.comments.create.useMutation({
    onSuccess: () => {
      setDraft('');
      invalidate();
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Comment failed: ${err.message}` }),
  });
  const update = trpc.comments.update.useMutation({
    onSuccess: () => {
      setEditing(null);
      invalidate();
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Edit failed: ${err.message}` }),
  });
  const remove = trpc.comments.delete.useMutation({
    onSuccess: invalidate,
    onError: (err) =>
      toast.push({ kind: 'error', message: `Delete failed: ${err.message}` }),
  });

  return (
    <div className="mt-2 border-t border-zinc-800/70 pt-2">
      {comments.isLoading && (
        <p className="text-[11px] text-zinc-600">Loading comments…</p>
      )}

      <ul className="space-y-2">
        {comments.data?.map((comment) => (
          <li key={comment.id} className="rounded-lg bg-zinc-950/50 px-3 py-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="min-w-0 truncate text-[11px] text-zinc-400">
                <span className="font-medium text-zinc-300">
                  {comment.authorName ?? comment.authorEmail}
                </span>
                {comment.mine && (
                  <span className="ml-1 text-zinc-600">(you)</span>
                )}
              </p>
              <span className="shrink-0 text-[10px] text-zinc-600">
                {formatWhen(comment.createdAt)}
              </span>
            </div>

            {editing?.id === comment.id ? (
              <div className="mt-1.5 space-y-1.5">
                <textarea
                  value={editing.body}
                  onChange={(event) =>
                    setEditing({ id: comment.id, body: event.target.value })
                  }
                  rows={2}
                  aria-label="Edit comment"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-nexus-500"
                />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      if (!editing.body.trim()) return;
                      update.mutate({
                        commentId: comment.id,
                        bodyMd: editing.body.trim(),
                      });
                    }}
                    disabled={update.isPending || !editing.body.trim()}
                    className="rounded border border-nexus-700 px-2 py-0.5 text-[11px] text-nexus-200 hover:bg-nexus-950/50 disabled:opacity-40"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="rounded border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-zinc-300">
                {comment.bodyMd}
              </p>
            )}

            {!editing && (comment.mine || comment.canDelete) && (
              <div className="mt-1 flex gap-2 text-[10px] text-zinc-600">
                {comment.mine && (
                  <button
                    onClick={() =>
                      setEditing({ id: comment.id, body: comment.bodyMd })
                    }
                    className="hover:text-zinc-300"
                  >
                    Edit
                  </button>
                )}
                {comment.canDelete && (
                  <button
                    onClick={() => remove.mutate({ commentId: comment.id })}
                    disabled={remove.isPending}
                    className="hover:text-red-400 disabled:opacity-40"
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {comments.data?.length === 0 && !comments.isLoading && (
        <p className="text-[11px] text-zinc-600">
          No comments yet — start the discussion.
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          create.mutate({
            workspaceId,
            targetKind,
            targetId,
            bodyMd: draft.trim(),
          });
        }}
        className="mt-2 flex items-end gap-2"
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a comment…"
          rows={1}
          aria-label="New comment"
          className="min-w-0 flex-1 resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-nexus-500"
        />
        <button
          type="submit"
          disabled={create.isPending || !draft.trim()}
          className="rounded-lg bg-nexus-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
        >
          {create.isPending ? 'Saving…' : 'Comment'}
        </button>
      </form>
    </div>
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
