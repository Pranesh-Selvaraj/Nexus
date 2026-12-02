import { useState } from 'react';

import { useTranslation } from '../../i18n';
import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';
import { DocumentList } from './DocumentList';
import { UploadDropzone } from './UploadDropzone';

/**
 * The collections gallery.
 *
 * A collection is a workspace whose sources several topics can include, so this
 * page reuses the topic's own source components with the collection's id: the
 * same uploader, the same document list, the same indexing states. Nothing here
 * is a second implementation of the library.
 */
export function CollectionsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const utils = trpc.useUtils();
  const collections = trpc.collection.list.useQuery({});
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const create = trpc.collection.create.useMutation({
    onSuccess: (created) => {
      setSelected(created.id);
      setName('');
      void utils.collection.list.invalidate({});
      toast.push({ kind: 'success', message: `Created “${created.name}”` });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const update = trpc.collection.update.useMutation({
    onSuccess: () => {
      setRenaming(null);
      void utils.collection.list.invalidate({});
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const remove = trpc.collection.remove.useMutation({
    onSuccess: (_, variables) => {
      if (selected === variables.collectionId) setSelected(null);
      void utils.collection.list.invalidate({});
      toast.push({ kind: 'info', message: 'Collection deleted' });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const items = collections.data ?? [];
  const active = items.find((item) => item.id === selected) ?? null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              {t('nav.collections')}
            </h1>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-zinc-500">
              A collection is a set of sources several topics can use without
              copying them. Attach one from a topic's sources rail.
            </p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim() === '') return;
              create.mutate({ name: name.trim() });
            }}
            className="flex items-center gap-1.5"
          >
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="New collection name"
              placeholder="New collection…"
              className="w-48 rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
            />
            <button
              type="submit"
              disabled={name.trim() === '' || create.isPending}
              className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              Create
            </button>
          </form>
        </header>

        <div className="mt-5 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <ul aria-label="Collections" className="space-y-1">
            {items.map((collection) => (
              <li key={collection.id}>
                <button
                  type="button"
                  onClick={() => setSelected(collection.id)}
                  aria-current={selected === collection.id ? 'true' : undefined}
                  className={`flex w-full items-baseline gap-2 rounded-lg px-3 py-2 text-start transition-colors ${
                    selected === collection.id
                      ? 'bg-surface-hover text-zinc-100'
                      : 'text-zinc-300 hover:bg-surface-hover'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-[13px]">
                    {collection.name}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                    {collection.documentCount}
                  </span>
                </button>
              </li>
            ))}
            {items.length === 0 && (
              <li className="rounded-xl border border-dashed border-line px-3 py-6 text-[11px] leading-relaxed text-zinc-500">
                No collections yet. Create one, add sources, then attach it to
                any topic that should use them.
              </li>
            )}
          </ul>

          <section aria-label="Collection" className="min-w-0">
            {active ? (
              <div className="rounded-xl border border-line">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  {renaming === active.id ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (renameDraft.trim() === '') return;
                        update.mutate({
                          collectionId: active.id,
                          name: renameDraft.trim(),
                        });
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        value={renameDraft}
                        onChange={(event) => setRenameDraft(event.target.value)}
                        aria-label="Collection name"
                        className="w-52 rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenaming(null)}
                        className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="min-w-0">
                      <h2 className="truncate text-[14px] font-semibold text-zinc-100">
                        {active.name}
                      </h2>
                      <p className="text-[11px] text-zinc-500">
                        {active.documentCount} source
                        {active.documentCount === 1 ? '' : 's'} · shared into
                        topics
                      </p>
                    </div>
                  )}
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(active.id);
                        setRenameDraft(active.name);
                      }}
                      className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            `Delete “${active.name}” and its sources? Topics using it keep working.`,
                          )
                        ) {
                          remove.mutate({ collectionId: active.id });
                        }
                      }}
                      className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover hover:text-red-300"
                    >
                      Delete
                    </button>
                  </span>
                </div>

                <div className="px-4 py-3">
                  <UploadDropzone workspaceId={active.id} />
                </div>
                <DocumentList workspaceId={active.id} />
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-[11px] text-zinc-500">
                Select a collection to add and manage its sources.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
