import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { formatRelative } from '../chat/utils';
import { DeckCards } from './DeckCards';

/** A retention figure as a chip: green when strong, amber when slipping. */
function retentionChip(retention: number | null): {
  label: string;
  className: string;
  title: string;
} {
  if (retention == null) {
    return {
      label: 'not reviewed',
      className: 'border-zinc-800 text-zinc-500',
      title: 'No reviews in the last 30 days',
    };
  }
  const pct = Math.round(retention * 100);
  const className =
    retention >= 0.85
      ? 'border-emerald-800/60 bg-emerald-950/30 text-emerald-300'
      : retention >= 0.7
        ? 'border-amber-800/60 bg-amber-950/30 text-amber-300'
        : 'border-red-800/60 bg-red-950/30 text-red-300';
  return {
    label: `${pct}% retained`,
    className,
    title: `Share of this deck's reviews rated Hard/Good/Easy in the last 30 days`,
  };
}

export function Decks({
  workspaceId,
  onReview,
}: {
  workspaceId: string;
  onReview: (deckId: string) => void;
}) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const decks = trpc.study.decks.list.useQuery({ workspaceId });
  const documents = trpc.document.listByWorkspace.useQuery({ workspaceId });
  const [newDeck, setNewDeck] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [count, setCount] = useState('8');
  // Which deck's cards are expanded in the browser.
  const [openDeck, setOpenDeck] = useState<string | null>(null);
  const [deletingDeck, setDeletingDeck] = useState<{
    id: string;
    name: string;
    cardCount: number;
  } | null>(null);

  const invalidate = () => {
    void utils.study.decks.list.invalidate({ workspaceId });
    void utils.study.progress.invalidate({ workspaceId });
  };

  const createDeck = trpc.study.decks.create.useMutation({
    onSuccess: () => {
      setNewDeck('');
      invalidate();
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Create deck failed: ${err.message}`,
      }),
  });
  const deleteDeck = trpc.study.decks.delete.useMutation({
    onSuccess: (_, variables) => {
      setDeletingDeck(null);
      if (openDeck === variables.deckId) setOpenDeck(null);
      invalidate();
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Delete failed: ${err.message}` }),
  });
  const generate = trpc.study.cards.generate.useMutation({
    onSuccess: (data) => {
      toast.push({
        kind: 'success',
        message: `Created ${data.created.length} flashcard${data.created.length === 1 ? '' : 's'}.`,
      });
      invalidate();
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Generation failed: ${err.message}`,
      }),
  });

  const exportQuery = trpc.study.cards.exportCsv.useQuery(
    { workspaceId },
    { enabled: false },
  );

  async function downloadCsv() {
    const result = await exportQuery.refetch();
    const payload = result.data;
    if (!payload) return;
    const blob = new Blob([payload.csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = payload.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-lg font-semibold">Decks</h2>
        <ul className="mt-3 space-y-2">
          {decks.data?.map((deck) => {
            const chip = retentionChip(deck.retention30d);
            const dueShare =
              deck.cardCount === 0
                ? 0
                : Math.round((deck.dueCount / deck.cardCount) * 100);
            return (
              <li
                key={deck.id}
                className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 transition-colors hover:border-zinc-700"
              >
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenDeck(openDeck === deck.id ? null : deck.id)
                      }
                      aria-expanded={openDeck === deck.id}
                      title="Browse and edit this deck's cards"
                      className="block max-w-full truncate text-start text-sm font-medium hover:text-nexus-200"
                    >
                      {deck.name}
                      <span className="ms-2 text-[10px] font-normal text-zinc-500">
                        {openDeck === deck.id ? 'Hide cards' : 'Cards'}
                      </span>
                    </button>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {deck.cardCount} card{deck.cardCount === 1 ? '' : 's'} ·{' '}
                      <span
                        className={
                          deck.dueCount > 0 ? 'text-amber-300' : undefined
                        }
                      >
                        {deck.dueCount} due
                      </span>
                      {deck.newCount > 0 ? ` · ${deck.newCount} new` : ''}
                    </p>
                  </div>
                  <span
                    title={chip.title}
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums ${chip.className}`}
                  >
                    {chip.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onReview(deck.id)}
                    disabled={deck.dueCount === 0}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      deck.dueCount === 0
                        ? 'border border-zinc-800 text-zinc-500'
                        : 'bg-nexus-600 text-white hover:bg-nexus-500'
                    }`}
                  >
                    {deck.dueCount === 0 ? 'Caught up' : 'Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeletingDeck({
                        id: deck.id,
                        name: deck.name,
                        cardCount: deck.cardCount,
                      })
                    }
                    className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                    title="Delete deck"
                    aria-label={`Delete deck: ${deck.name}`}
                  >
                    ✕
                  </button>
                </div>
                {deck.cardCount > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <div
                      className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-800"
                      role="img"
                      aria-label={`${deck.dueCount} of ${deck.cardCount} cards due`}
                    >
                      <div
                        className="h-full rounded-full bg-amber-400/80 transition-[width]"
                        style={{ width: `${dueShare}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-[10px] text-zinc-600">
                      {deck.lastReviewedAt
                        ? `last reviewed ${formatRelative(deck.lastReviewedAt)}`
                        : 'never reviewed'}
                    </span>
                  </div>
                )}
                {openDeck === deck.id && (
                  <DeckCards deckId={deck.id} onChanged={invalidate} />
                )}
              </li>
            );
          })}
          {decks.data?.length === 0 && (
            <li className="rounded-xl border border-dashed border-zinc-800 px-4 py-6 text-center text-xs text-zinc-600">
              No decks yet. Generate cards from a document below.
            </li>
          )}
        </ul>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (newDeck.trim()) {
              createDeck.mutate({ workspaceId, name: newDeck.trim() });
            }
          }}
          className="mt-3 flex gap-2"
        >
          <input
            value={newDeck}
            onChange={(event) => setNewDeck(event.target.value)}
            placeholder="New deck name"
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          />
          <button
            type="submit"
            disabled={!newDeck.trim() || createDeck.isPending}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
          >
            Add deck
          </button>
        </form>
      </section>

      {deletingDeck && (
        <ConfirmDialog
          label="Delete deck"
          heading="Delete deck"
          body={`Delete “${deletingDeck.name}” and its ${deletingDeck.cardCount} card${deletingDeck.cardCount === 1 ? '' : 's'}? Review history for those cards goes with it.`}
          confirmLabel="Delete deck"
          pending={deleteDeck.isPending}
          onCancel={() => setDeletingDeck(null)}
          onConfirm={() => deleteDeck.mutate({ deckId: deletingDeck.id })}
        />
      )}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
        <h3 className="text-sm font-semibold">
          Generate cards from a document
        </h3>
        <p className="mt-1 text-xs text-zinc-500">
          The chat model turns the document's indexed passages into flashcards.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={documentId}
            onChange={(event) => setDocumentId(event.target.value)}
            aria-label="Document"
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          >
            <option value="">Select a document…</option>
            {documents.data
              ?.filter((doc) => doc.status === 'ready')
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
          </select>
          <input
            type="number"
            min={1}
            max={30}
            value={count}
            onChange={(event) => setCount(event.target.value)}
            aria-label="Number of cards"
            className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          />
          <button
            onClick={() =>
              generate.mutate({
                workspaceId,
                documentId,
                count: Math.min(30, Math.max(1, Number(count) || 8)),
              })
            }
            disabled={!documentId || generate.isPending}
            className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
          >
            {generate.isPending ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </section>

      <section className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
        <div>
          <p className="text-sm font-medium">Export to Anki</p>
          <p className="text-xs text-zinc-500">
            Downloads a CSV (front, back) that Anki imports directly.
          </p>
        </div>
        <button
          onClick={() => void downloadCsv()}
          disabled={exportQuery.isFetching}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
        >
          {exportQuery.isFetching ? 'Exporting…' : 'Export CSV'}
        </button>
      </section>
    </div>
  );
}
