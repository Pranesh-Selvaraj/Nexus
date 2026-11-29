import { useMemo, useState } from 'react';

import type { WorkspaceDTO } from '@nexus/contracts';

import {
  IconChevronDown,
  IconDots,
  IconFolder,
  IconPlus,
} from '../../components/Icons';
import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { buildTopicTree } from './topic-tree';
import { useCollapsedFolders } from './useCollapsedFolders';

/**
 * The topic list in the rail, organised into the user's folders (#137).
 *
 * Folders are personal: filing a topic changes nobody else's sidebar, which is
 * why the assignment lives in `folder_assignments(user, workspace)` and every
 * mutation here is scoped to the caller on the server too.
 */
export function TopicTree({
  page,
  topicId,
  onOpenTopic,
}: {
  page: 'home' | 'topics' | 'notes' | 'calendar' | 'topic' | 'settings';
  topicId: string | null;
  onOpenTopic: (id: string) => void;
}) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const workspaces = trpc.workspace.list.useQuery(undefined);
  const folders = trpc.folders.list.useQuery(undefined);
  const [folded, toggleFolded] = useCollapsedFolders();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const invalidate = () => {
    void utils.folders.list.invalidate();
    void utils.workspace.list.invalidate();
  };

  const createFolder = trpc.folders.create.useMutation({
    onSuccess: (folder) => {
      setCreating(false);
      setNewName('');
      invalidate();
      toast.push({
        kind: 'success',
        message: `Folder “${folder.name}” created`,
      });
    },
    onError: (error) =>
      toast.push({
        kind: 'error',
        message: `Could not create: ${error.message}`,
      }),
  });
  const assign = trpc.folders.assign.useMutation({
    onSuccess: () => invalidate(),
    onError: (error) =>
      toast.push({
        kind: 'error',
        message: `Could not move: ${error.message}`,
      }),
  });
  const removeFolder = trpc.folders.delete.useMutation({
    onSuccess: () => {
      invalidate();
      toast.push({
        kind: 'info',
        message: 'Folder removed — its topics are still here, unfiled',
      });
    },
  });

  const tree = useMemo(
    () => buildTopicTree(folders.data ?? [], workspaces.data ?? []),
    [folders.data, workspaces.data],
  );

  function submitFolder() {
    const name = newName.trim();
    if (!name) {
      setCreating(false);
      return;
    }
    createFolder.mutate({ name });
  }

  /** Per-topic menu: file it into a folder, or take it out of one. */
  function moveMenu(
    topic: WorkspaceDTO,
    currentFolderId: string | null,
  ): MenuItem[] {
    const items: MenuItem[] = tree.folders.map((folder) => ({
      id: `folder-${folder.id}`,
      label: folder.name,
      icon: <IconFolder />,
      onSelect: () =>
        assign.mutate({ workspaceId: topic.id, folderId: folder.id }),
    }));
    if (items.length === 0) {
      items.push({
        id: 'no-folders',
        label: 'Create a folder first',
        onSelect: () => {
          setCreating(true);
        },
      });
    }
    if (currentFolderId) {
      items.push({
        id: 'unfile',
        label: 'Remove from folder',
        onSelect: () =>
          assign.mutate({ workspaceId: topic.id, folderId: null }),
      });
    }
    return items;
  }

  const topicRow = (topic: WorkspaceDTO, folderId: string | null) => {
    const active = page === 'topic' && topicId === topic.id;
    return (
      <div key={topic.id} className="group/row relative flex items-center">
        <button
          onClick={() => onOpenTopic(topic.id)}
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-[13px] transition-colors ${
            active
              ? 'bg-surface-hover text-zinc-100'
              : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-100'
          }`}
        >
          <span dir="auto" className="min-w-0 flex-1 truncate">
            {topic.name}
          </span>
          <span className="shrink-0 text-[10px] tabular-nums text-zinc-600 group-hover/row:opacity-0">
            {topic.documentCount}
          </span>
        </button>
        <div className="absolute end-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100">
          <PopoverMenu
            align="end"
            items={moveMenu(topic, folderId)}
            trigger={({ open, toggle, triggerRef, id }) => (
              <button
                ref={triggerRef}
                onClick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={id}
                aria-label={`Organise ${topic.name}`}
                className={`rounded p-1 text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100 ${
                  open ? 'bg-surface-hover text-zinc-100' : ''
                }`}
              >
                <IconDots className="h-3.5 w-3.5" />
              </button>
            )}
          />
        </div>
      </div>
    );
  };

  if (workspaces.isLoading) {
    return <p className="px-2 py-1 text-[11px] text-zinc-600">Loading…</p>;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-3">
        <span className="text-[11px] font-medium text-zinc-500">
          Your topics
        </span>
        <button
          onClick={() => setCreating((open) => !open)}
          aria-label="New folder"
          title="New folder"
          className="rounded p-1 text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-200"
        >
          <IconPlus className="h-3.5 w-3.5" />
        </button>
      </div>

      {creating && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitFolder();
          }}
          className="px-2 pb-1 pt-1.5"
        >
          <input
            autoFocus
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setCreating(false);
                setNewName('');
              }
            }}
            onBlur={() => {
              if (!newName.trim()) setCreating(false);
            }}
            placeholder="Folder name"
            aria-label="Folder name"
            maxLength={60}
            className="w-full rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
          />
        </form>
      )}

      <div className="mt-1.5 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {tree.folders.map((folder) => {
          const open = !folded.has(folder.id);
          return (
            <div key={folder.id} className="mb-1">
              <div className="group/folder flex items-center gap-1">
                <button
                  onClick={() => toggleFolded(folder.id)}
                  aria-label={`Folder ${folder.name}`}
                  aria-expanded={open}
                  className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1.5 py-1 text-start text-[11px] font-medium text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-300"
                >
                  <IconChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform ${open ? '' : '-rotate-90'}`}
                  />
                  <span className="truncate">{folder.name}</span>
                  <span className="shrink-0 text-[10px] tabular-nums text-zinc-600">
                    {folder.topics.length}
                  </span>
                </button>
                <PopoverMenu
                  align="end"
                  items={[
                    {
                      id: 'delete',
                      label: 'Delete folder',
                      tone: 'danger',
                      onSelect: () =>
                        removeFolder.mutate({ folderId: folder.id }),
                    },
                  ]}
                  trigger={({ toggle, triggerRef, id, open: menuOpen }) => (
                    <button
                      ref={triggerRef}
                      onClick={toggle}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      aria-controls={id}
                      aria-label={`Folder options for ${folder.name}`}
                      className="rounded p-1 text-zinc-600 opacity-0 transition-opacity hover:text-zinc-300 focus-visible:opacity-100 group-hover/folder:opacity-100"
                    >
                      <IconDots className="h-3 w-3" />
                    </button>
                  )}
                />
              </div>
              {open && (
                <div className="ms-1.5 space-y-px border-s border-line ps-1.5">
                  {folder.topics.map((topic) => topicRow(topic, folder.id))}
                  {folder.topics.length === 0 && (
                    <p className="px-2 py-1 text-[10px] leading-relaxed text-zinc-600">
                      Empty — use the ⋯ menu on a topic to move it here.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <div className="mt-2 space-y-px">
          {tree.folders.length > 0 && tree.unfiled.length > 0 && (
            <p className="px-2.5 pb-0.5 text-[10px] font-medium text-zinc-600">
              No folder
            </p>
          )}
          {tree.unfiled.map((topic) => topicRow(topic, null))}
        </div>

        {(workspaces.data?.length ?? 0) === 0 && (
          <p className="px-2 py-1 text-[11px] leading-relaxed text-zinc-600">
            No topics yet. Create one to start learning.
          </p>
        )}
      </div>
    </div>
  );
}
