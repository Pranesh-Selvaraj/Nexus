import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * Sources this topic uses from another topic.
 *
 * There is no "collection" to create: if two topics should read the same
 * documents, one of them shares its sources with the other. Nothing is copied,
 * the sharing topic keeps its own members and conversations, and the documents
 * are read-only here — editing them belongs to the topic that owns them.
 *
 * Sharing is one level deep, so the picker only offers topics that are not
 * themselves using shared sources. When this topic is the one sharing its own
 * sources onward, the picker explains why it is empty instead of pretending
 * there is nothing to choose.
 */
export function SharedSourcesSection({
  topicId,
  canEdit,
  onChanged,
}: {
  topicId: string;
  /** Only an editor of this topic may share or unshare. */
  canEdit: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const publicConfig = trpc.config.public.useQuery(undefined);
  const sharingEnabled = publicConfig.data?.features.sharing ?? false;
  const sharing = trpc.sharing.list.useQuery(
    { topicId },
    // Collaboration is opt-in; asking for a list that must be empty would show
    // a "nothing shared" message on every topic of a single-person instance.
    { enabled: sharingEnabled },
  );
  const documents = trpc.sharing.documents.useQuery({ topicId });
  const attach = trpc.sharing.attach.useMutation();
  const detach = trpc.sharing.detach.useMutation();
  const [chosen, setChosen] = useState('');

  const shared = sharing.data?.shared ?? [];
  const attachable = sharing.data?.attachable ?? [];
  const blocked = sharing.data?.blocked ?? null;

  function refresh(): void {
    void utils.sharing.list.invalidate({ topicId });
    void utils.sharing.documents.invalidate({ topicId });
    onChanged();
  }

  async function share(sourceWorkspaceId: string): Promise<void> {
    if (sourceWorkspaceId === '') return;
    try {
      await attach.mutateAsync({ topicId, sourceWorkspaceId });
      setChosen('');
      refresh();
      toast.push({
        kind: 'success',
        message: 'Sources shared into this topic',
      });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not share',
      });
    }
  }

  if (!sharingEnabled) return null;

  return (
    <section
      aria-label="Shared sources"
      className="mt-3 border-t border-line px-3 pt-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          From other topics
        </h3>
        <span className="text-[10px] text-zinc-600">
          {shared.length} shared
        </span>
      </div>

      {shared.length === 0 ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
          Nothing shared in. Another topic can lend its sources here without
          copying them.
        </p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {shared.map((source) => (
            <li
              key={source.id}
              className="flex items-center gap-2 rounded-lg border border-line px-2 py-1"
            >
              <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-300">
                {source.name}
              </span>
              <span className="shrink-0 text-[10px] text-zinc-500">
                {source.documentCount} source
                {source.documentCount === 1 ? '' : 's'}
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    detach.mutate(
                      { topicId, sourceWorkspaceId: source.id },
                      { onSuccess: refresh },
                    )
                  }
                  aria-label={`Stop using sources from ${source.name}`}
                  className="shrink-0 rounded px-1 text-[10px] text-zinc-500 hover:text-red-300"
                >
                  Detach
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && attachable.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5">
          <label htmlFor="share-source" className="sr-only">
            Topic to share sources from
          </label>
          <select
            id="share-source"
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
            className="min-w-0 flex-1 rounded border border-line bg-surface-hover px-2 py-1 text-[11px] text-zinc-200 outline-none focus:border-nexus-500"
          >
            <option value="">Share sources from…</option>
            {attachable.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name} ({source.documentCount})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void share(chosen)}
            disabled={chosen === '' || attach.isPending}
            className="shrink-0 rounded bg-nexus-600 px-2 py-1 text-[10px] font-medium text-white disabled:opacity-40"
          >
            Share
          </button>
        </div>
      )}

      {canEdit && blocked === 'shares_own' && (
        <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">
          This topic is already using shared sources, so it cannot pass them on.
          Share the topic the sources come from instead.
        </p>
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
              +{(documents.data?.length ?? 0) - 6} more from shared sources
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
