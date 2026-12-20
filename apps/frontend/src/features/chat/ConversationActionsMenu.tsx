import { useState } from 'react';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { RenameDialog } from '../../components/RenameDialog';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { IconDownload, IconPencil, IconTrash } from '../../components/Icons';
import { conversationFileName, conversationMarkdown } from './export';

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
  anchor = null,
}: {
  conversation: {
    id: string;
    title: string;
    archived?: boolean;
    workspaceName?: string;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (id: string) => void;
  /** Right-click point: open at the pointer instead of beside the trigger. */
  anchor?: { x: number; y: number } | null;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);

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
      setConfirming(false);
      refresh();
      toast.push({ kind: 'info', message: 'Conversation deleted' });
      onDeleted?.(conversation.id);
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  async function exportConversation(): Promise<void> {
    try {
      const messages = await utils.chat.messages.fetch({
        conversationId: conversation.id,
      });
      const markdown = conversationMarkdown({
        title: conversation.title,
        workspaceName: conversation.workspaceName,
        messages,
      });
      const blob = new Blob([markdown], {
        type: 'text/markdown;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = conversationFileName(conversation.title);
      link.click();
      URL.revokeObjectURL(url);
      toast.push({ kind: 'success', message: 'Exported as Markdown' });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: `Export failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const archived = conversation.archived === true;
  const items: MenuItem[] = [
    {
      id: 'rename',
      label: 'Rename…',
      icon: <IconPencil />,
      onSelect: () => setRenaming(true),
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
      id: 'export',
      label: 'Export as Markdown',
      icon: <IconDownload />,
      onSelect: () => void exportConversation(),
    },
    {
      id: 'delete',
      label: 'Delete…',
      icon: <IconTrash />,
      tone: 'danger',
      onSelect: () => setConfirming(true),
    },
  ];

  return (
    <>
      <PopoverMenu
        ariaLabel={`Actions for ${conversation.title}`}
        open={open}
        onOpenChange={onOpenChange}
        align="end"
        anchor={anchor}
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
        <RenameDialog
          label="Rename conversation"
          heading="Rename conversation"
          inputLabel="Conversation title"
          initial={conversation.title}
          pending={rename.isPending}
          onCancel={() => setRenaming(false)}
          onSubmit={(next) =>
            rename.mutate({ conversationId: conversation.id, title: next })
          }
        />
      )}
      {confirming && (
        <ConfirmDialog
          label="Delete conversation"
          heading="Delete conversation"
          body={`Delete “${conversation.title}”? Its messages and citations are removed and cannot be recovered.`}
          confirmLabel="Delete conversation"
          pending={remove.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => remove.mutate({ conversationId: conversation.id })}
        />
      )}
    </>
  );
}
