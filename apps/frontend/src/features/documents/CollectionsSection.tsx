import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * Shared collections in a topic's sources rail.
 *
 * A collection is a workspace whose sources can be included in any topic the
 * reader can open. Attaching one does not copy anything: the topic's retrieval
 * searches the collection's chunks too, and detaching removes that access. The
 * documents are read-only here — editing them belongs to the collection.
 */
export function CollectionsSection({
  topicId,
  canEdit,
  onChanged,
}: {
  topicId: string;
  /** Only an editor of the topic may attach or detach. */
  canEdit: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const collections = trpc.collection.list.useQuery({ topicId });
  const documents = trpc.collection.documents.useQuery({ topicId });
  const create = trpc.collection.create.useMutation();
  const attach = trpc.collection.attach.useMutation();
  const detach = trpc.collection.detach.useMutation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const attached = (collections.data ?? []).filter(
    (collection) => collection.attached,
  );
  const available = (collections.data ?? []).filter(
    (collection) => !collection.attached,
  );

  function refresh(): void {
    void utils.collection.list.invalidate({ topicId });
    void utils.collection.documents.invalidate({ topicId });
    onChanged();
  }

  async function attachCollection(collectionId: string): Promise<void> {
    try {
      await attach.mutateAsync({ topicId, collectionId });
      refresh();
      toast.push({ kind: 'success', message: 'Collection attached' });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Attach failed',
      });
    }
  }

  async function createCollection(): Promise<void> {
    const trimmed = name.trim();
    if (trimmed === '') return;
    try {
      const created = await create.mutateAsync({ name: trimmed });
      setName('');
      await attach.mutateAsync({ topicId, collectionId: created.id });
      refresh();
      toast.push({
        kind: 'success',
        message: `Created “${created.name}” and attached it`,
      });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not create',
      });
    }
  }

  return (
    <section
      aria-label="Shared collections"
      className="mt-3 border-t border-line px-3 pt-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          Shared collections
        </h3>
        {canEdit && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className="rounded-lg border border-line px-2 py-0.5 text-[10px] text-zinc-400 hover:bg-surface-hover"
          >
            {open ? 'Done' : 'Attach'}
          </button>
        )}
      </div>

      {attached.length === 0 && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
          No shared collections. A collection is a set of sources several topics
          can use without copying them.
        </p>
      )}

      <ul className="mt-1.5 space-y-1">
        {attached.map((collection) => (
          <li
            key={collection.id}
            className="flex items-center gap-2 rounded-lg border border-line px-2 py-1"
          >
            <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-300">
              {collection.name}
            </span>
            <span className="shrink-0 text-[10px] text-zinc-500">
              {collection.documentCount} source
              {collection.documentCount === 1 ? '' : 's'}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  detach.mutate(
                    { topicId, collectionId: collection.id },
                    { onSuccess: refresh },
                  )
                }
                aria-label={`Detach collection ${collection.name}`}
                className="shrink-0 rounded px-1 text-[10px] text-zinc-500 hover:text-red-300"
              >
                Detach
              </button>
            )}
          </li>
        ))}
      </ul>

      {open && canEdit && (
        <div className="mt-2 rounded-lg border border-line p-2">
          {available.length > 0 ? (
            <ul className="space-y-1">
              {available.map((collection) => (
                <li key={collection.id}>
                  <button
                    type="button"
                    onClick={() => void attachCollection(collection.id)}
                    className="w-full truncate rounded px-1.5 py-1 text-start text-[11px] text-zinc-300 hover:bg-surface-hover"
                  >
                    {collection.name}
                    <span className="ms-1 text-[10px] text-zinc-500">
                      ({collection.documentCount})
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[10px] text-zinc-500">
              No other collections yet.
            </p>
          )}
          <div className="mt-2 flex items-center gap-1.5">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="New collection name"
              placeholder="New collection…"
              className="min-w-0 flex-1 rounded border border-line bg-surface-hover px-2 py-1 text-[11px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
            />
            <button
              type="button"
              onClick={() => void createCollection()}
              disabled={name.trim() === '' || create.isPending}
              className="shrink-0 rounded bg-nexus-600 px-2 py-1 text-[10px] font-medium text-white disabled:opacity-40"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {(documents.data ?? []).length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {documents.data?.slice(0, 6).map((document) => (
            <li
              key={document.id}
              className="flex items-center gap-1.5 text-[11px] text-zinc-500"
            >
              <span className="rounded border border-line px-1 text-[9px] uppercase">
                {document.fileType ?? 'txt'}
              </span>
              <span className="truncate">{document.title}</span>
              <span className="ms-auto shrink-0 text-[10px]">
                {document.status === 'ready' ? 'ready' : document.status}
              </span>
            </li>
          ))}
          {(documents.data?.length ?? 0) > 6 && (
            <li className="text-[10px] text-zinc-600">
              +{(documents.data?.length ?? 0) - 6} more from collections
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
