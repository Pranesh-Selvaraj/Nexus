import { useEffect, useState } from 'react';

import type { WorkspaceRole } from '@nexus/contracts';

import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import {
  IconDownload,
  IconPencil,
  IconTrash,
  IconUsers,
} from '../../components/Icons';

/**
 * What can be done to a topic, from the rail.
 *
 * A topic is the only container in Nexus, so everything that belongs to it has
 * to be reachable without opening it first: rename, members, export, delete.
 * The menu opens from a `…` button AND from a right-click on the row, because a
 * list this central should behave the way list rows are expected to behave.
 */
export function TopicActionsMenu({
  topic,
  open,
  onOpenChange,
  onRenamed,
  onDeleted,
  onOpenMembers,
  onShareLink,
  alwaysVisible = false,
}: {
  /** Only what the actions need, so the rail and the gallery can both pass it. */
  topic: {
    id: string;
    name: string;
    documentCount: number;
    role?: WorkspaceRole | null;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenamed: (name: string) => void;
  onDeleted: () => void;
  /** Open the topic and ask it to show its members dialog. */
  onOpenMembers: () => void;
  /** Open the read-only share-link dialog (owner, collaboration enabled). */
  onShareLink?: () => void;
  /** Keep the trigger visible (headers); rail rows reveal it on hover. */
  alwaysVisible?: boolean;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(topic.name);

  const rename = trpc.workspace.update.useMutation({
    onSuccess: (updated) => {
      setRenaming(false);
      void utils.workspace.list.invalidate();
      onRenamed(updated.name);
      toast.push({ kind: 'success', message: `Renamed to “${updated.name}”` });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const remove = trpc.workspace.delete.useMutation({
    onSuccess: () => {
      void utils.workspace.list.invalidate();
      void utils.dashboard.overview.invalidate();
      toast.push({ kind: 'info', message: 'Topic deleted' });
      onDeleted();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  async function exportTopic(): Promise<void> {
    try {
      const res = await fetch(`/api/workspaces/${topic.id}/export.zip`, {
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') ?? '';
      const fileName =
        /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'nexus-topic.zip';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.push({
        kind: 'error',
        message: `Export failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const isOwner = topic.role === 'owner';
  const publicConfig = trpc.config.public.useQuery(undefined);
  const sharingEnabled = publicConfig.data?.features.sharing ?? false;
  const items: MenuItem[] = [
    {
      id: 'rename',
      label: 'Rename…',
      icon: <IconPencil />,
      onSelect: () => {
        setName(topic.name);
        setRenaming(true);
      },
    },
    ...(sharingEnabled
      ? [
          {
            id: 'members',
            label: 'Members & sharing',
            icon: <IconUsers />,
            onSelect: onOpenMembers,
          },
        ]
      : []),
    ...(sharingEnabled && isOwner && onShareLink
      ? [
          {
            id: 'share-link',
            label: 'Share link…',
            onSelect: onShareLink,
          },
        ]
      : []),
    {
      id: 'export',
      label: 'Export as archive',
      icon: <IconDownload />,
      onSelect: () => void exportTopic(),
    },
    ...(isOwner
      ? [
          {
            id: 'delete',
            label: 'Delete topic…',
            icon: <IconTrash />,
            tone: 'danger' as const,
            onSelect: () => {
              if (
                !window.confirm(
                  `Delete “${topic.name}” and its ${topic.documentCount} source${topic.documentCount === 1 ? '' : 's'}, conversations and notes? This cannot be undone.`,
                )
              ) {
                return;
              }
              remove.mutate({ workspaceId: topic.id });
            },
          },
        ]
      : []),
  ];

  return (
    <>
      <PopoverMenu
        ariaLabel={`Actions for ${topic.name}`}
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
            aria-label={`Actions for ${topic.name}`}
            title="Topic actions"
            onClick={(event) => {
              event.stopPropagation();
              toggle();
            }}
            className={`shrink-0 rounded px-1 text-[13px] leading-none transition-[color,opacity] ${
              isOpen
                ? 'text-zinc-200 opacity-100'
                : alwaysVisible
                  ? 'text-zinc-400 hover:text-zinc-200'
                  : 'text-zinc-500 opacity-0 hover:text-zinc-200 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100'
            }`}
          >
            <span aria-hidden>⋯</span>
          </button>
        )}
      />

      {renaming && (
        <RenameDialog
          initial={name}
          pending={rename.isPending}
          onCancel={() => setRenaming(false)}
          onSubmit={(next) =>
            rename.mutate({ workspaceId: topic.id, name: next })
          }
        />
      )}
    </>
  );
}

function RenameDialog({
  initial,
  pending,
  onCancel,
  onSubmit,
}: {
  initial: string;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (name: string) => void;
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
        aria-label="Rename topic"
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
            Rename topic
          </h2>
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-label="Topic name"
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
