import { useState } from 'react';

import type { FlashcardDTO } from '@nexus/contracts';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

/**
 * Browse and edit the cards in one deck.
 *
 * `study.cards.update` existed but nothing in the UI called it, so a card the
 * generator worded badly could only be deleted. This is the deck's card list:
 * edit the front/back, suspend a card (keeps it and its history, takes it out
 * of the due queue) or delete it.
 */
export function DeckCards({
  deckId,
  onChanged,
}: {
  deckId: string;
  /** Card counts and due counts changed; refresh the deck list too. */
  onChanged: () => void;
}) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const cards = trpc.study.cards.list.useQuery({ deckId });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [deleting, setDeleting] = useState<FlashcardDTO | null>(null);

  const refresh = () => {
    void utils.study.cards.list.invalidate({ deckId });
    onChanged();
  };
  const update = trpc.study.cards.update.useMutation({
    onSuccess: (_, variables) => {
      setEditingId(null);
      refresh();
      toast.push({
        kind: 'success',
        message:
          variables.suspended === undefined
            ? 'Card saved'
            : variables.suspended
              ? 'Card suspended'
              : 'Card unsuspended',
      });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Save failed: ${err.message}` }),
  });
  const remove = trpc.study.cards.delete.useMutation({
    onSuccess: () => {
      setDeleting(null);
      refresh();
      toast.push({ kind: 'info', message: 'Card deleted' });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Delete failed: ${err.message}` }),
  });

  if (cards.isLoading) {
    return (
      <p className="mt-3 px-1 text-[11px] text-zinc-500">Loading cards…</p>
    );
  }
  const list = cards.data ?? [];

  return (
    <>
      {list.length === 0 ? (
        <p className="mt-3 px-1 text-[11px] text-zinc-500">
          No cards in this deck yet.
        </p>
      ) : (
        <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto pe-1">
          {list.map((card) => (
            <li
              key={card.id}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              {editingId === card.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (front.trim() && back.trim()) {
                      update.mutate({
                        cardId: card.id,
                        front: front.trim(),
                        back: back.trim(),
                      });
                    }
                  }}
                >
                  <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                    Front
                    <input
                      data-autofocus
                      value={front}
                      onChange={(event) => setFront(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
                    />
                  </label>
                  <label className="mt-2 block text-[10px] uppercase tracking-wider text-zinc-500">
                    Back
                    <textarea
                      value={back}
                      onChange={(event) => setBack(event.target.value)}
                      rows={2}
                      className="mt-1 w-full resize-y rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
                    />
                  </label>
                  <div className="mt-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        update.isPending || !front.trim() || !back.trim()
                      }
                      className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                    >
                      {update.isPending ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] text-zinc-200">{card.front}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
                      {card.back}
                    </p>
                    {card.suspended && (
                      <span className="mt-1 inline-block rounded-full border border-amber-800/60 bg-amber-950/30 px-1.5 py-0.5 text-[9px] font-medium text-amber-300">
                        suspended
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(card.id);
                        setFront(card.front);
                        setBack(card.back);
                      }}
                      aria-label={`Edit card: ${card.front}`}
                      className="rounded px-1.5 py-1 text-[10px] text-zinc-400 hover:bg-surface-hover hover:text-zinc-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        update.mutate({
                          cardId: card.id,
                          suspended: !card.suspended,
                        })
                      }
                      aria-label={
                        card.suspended
                          ? `Unsuspend card: ${card.front}`
                          : `Suspend card: ${card.front}`
                      }
                      className="rounded px-1.5 py-1 text-[10px] text-zinc-400 hover:bg-surface-hover hover:text-zinc-100"
                    >
                      {card.suspended ? 'Unsuspend' : 'Suspend'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(card)}
                      aria-label={`Delete card: ${card.front}`}
                      className="rounded px-1.5 py-1 text-[10px] text-zinc-500 hover:bg-surface-hover hover:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog
          label="Delete card"
          heading="Delete card"
          body={`Delete “${deleting.front.slice(0, 80)}”? Its review history goes with it.`}
          confirmLabel="Delete card"
          pending={remove.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => remove.mutate({ cardId: deleting.id })}
        />
      )}
    </>
  );
}
