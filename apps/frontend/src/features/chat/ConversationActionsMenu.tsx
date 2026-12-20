import { useEffect, useState } from 'react';

import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { IconPencil, IconTrash } from '../../components/Icons';

/**
 * What can be done to a conversation, from wherever it is listed.
 *
 * The same menu on the rail's recent chats and inside a topic's history: rename,
 * archive (or restore) and delete. Conversations are cheap to recreate but
 * expensive to re-ask, so delete is confirmed and archive is the reversible
 * alternative — both point at the same place the server already enforces.
 */
export function ConversationActionsMenu({
  conversation,
  open,
  onOpenChange,
  onDeleted,
}: {
  conversation: { id: string; title: string; archived?: boolean };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (id: string) => void;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(conversation.title);

  const refresh = () => {
    void utils.chat.listByWorkspace.invalidate();
    void utils.chat.recent.invalidate();
  };

  const rename = trpc.chat.rename.useMutation({
    onSuccess: (updated) => {
      setRenaming(false);
      refresh();
      toast.push({ kind: 'success', message: `Renamed to “${updated.title}”` });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const archive = trpc.chat.archive.useMutation({
    onSuccess: (_, variables) => {
      refresh();
      toast.push({
        kind: 'info',
        message: variables.archived ? 'Archived' : 'Restored',
      });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const remove = trpc.chat.delete.useMutation({
    onSuccess: () => {
      refresh();
      toast.push({ kind: 'info', message: 'Conversation deleted' });
      onDeleted?.(conversation.id);
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const archived = conversation.archived === true;
  const items: MenuItem[] = [
    {
      id: 'rename',
      label: 'Rename…',
      icon: <IconPencil />,
      onSelect: () => {
        setTitle(conversation.title);
        setRenaming(true);
      },
    },
    {
      id: 'archive',
      label: archived ? 'Restore from archive' : 'Archive',
      onSelect: () =>
        archive.mutate({
          conversationId: conversation.id,
          archived: !archived,
        }),
    },
    {
      id: 'delete',
      label: 'Delete…',
      icon: <IconTrash />,
      tone: 'danger',
      onSelect: () => {
        if (
          !window.confirm(
            `Delete “${conversation.title}”? Its messages and citations are removed and cannot be recovered.`,
          )
        ) {
          return;
        }
        remove.mutate({ conversationId: conversation.id });
      },
    },
  ];

  return (
    <>
      <PopoverMenu
        ariaLabel={`Actions for ${conversation.title}`}
        open={open}
        onOpenChange={onOpenChange}
        align="end"
        items={items}
        trigger={({ toggle, open: isOpen, triggerRef, id }) => (
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            aria-controls={id}
            aria-label={`Actions for ${conversation.title}`}
            title="Conversation actions"
            onClick={(event) => {
              event.stopPropagation();
              toggle();
            }}
            className={`shrink-0 rounded px-1 text-[13px] leading-none transition-opacity ${
              isOpen
                ? 'text-zinc-200 opacity-100'
                : 'text-zinc-600 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100'
            } hover:text-zinc-200`}
          >
            <span aria-hidden>⋯</span>
          </button>
        )}
      />

      {renaming && (
        <RenameConversationDialog
          initial={title}
          pending={rename.isPending}
          onCancel={() => setRenaming(false)}
          onSubmit={(next) =>
            rename.mutate({ conversationId: conversation.id, title: next })
          }
        />
      )}
    </>
  );
}

function RenameConversationDialog({
  initial,
  pending,
  onCancel,
  onSubmit,
}: {
  initial: string;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (title: string) => void;
}) {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[18vh]">
      <div
        aria-hidden="true"
        onClick={onCancel}
        className="absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Rename conversation"
        className="relative w-full max-w-sm rounded-2xl border border-line bg-popover p-4 shadow-2xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const next = value.trim();
            if (next !== '' && next !== initial) onSubmit(next);
            else onCancel();
          }}
        >
          <h2 className="text-[13px] font-semibold text-zinc-100">
            Rename conversation
          </h2>
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-label="Conversation title"
            className="mt-2 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[13px] text-zinc-100 outline-none focus:border-nexus-500"
          />
          <div className="mt-3 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || value.trim() === ''}
              className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
            >
              {pending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
