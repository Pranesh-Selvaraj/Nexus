import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';
import type { CardItem, QuizItem } from './structured';

/**
 * Flashcards and quiz questions as controls, not as a JSON code block.
 *
 * A model that returns cards wants them flipped, and one that returns questions
 * wants them answered. Cards can be added to a deck in this topic (the deck
 * picker only appears when there is a choice to make); a quiz answer is checked
 * immediately and says why, but nothing is persisted — a one-off self-check is
 * not a review, and pretending otherwise would corrupt the study schedule.
 */
export function StructuredAnswer({
  workspaceId,
  answer,
}: {
  workspaceId: string;
  answer:
    { kind: 'cards'; items: CardItem[] } | { kind: 'quiz'; items: QuizItem[] };
}) {
  return answer.kind === 'cards' ? (
    <CardsWidget workspaceId={workspaceId} cards={answer.items} />
  ) : (
    <QuizWidget questions={answer.items} />
  );
}

function CardsWidget({
  workspaceId,
  cards,
}: {
  workspaceId: string;
  cards: CardItem[];
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const decks = trpc.study.decks.list.useQuery({ workspaceId });
  const createCard = trpc.study.cards.create.useMutation();
  const [deckId, setDeckId] = useState('');
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [added, setAdded] = useState(false);

  const deckList = decks.data ?? [];
  const activeDeckId = deckId || deckList[0]?.id || '';

  function toggle(index: number): void {
    setRevealed((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function addToDeck(): Promise<void> {
    if (!activeDeckId) return;
    try {
      for (const card of cards) {
        await createCard.mutateAsync({
          deckId: activeDeckId,
          front: card.front,
          back: card.back,
        });
      }
      setAdded(true);
      void utils.study.decks.list.invalidate({ workspaceId });
      toast.push({
        kind: 'success',
        message: `Added ${cards.length} card${cards.length === 1 ? '' : 's'} to the deck`,
      });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not add cards',
      });
    }
  }

  return (
    <section
      aria-label={`${cards.length} flashcards`}
      className="mt-2 rounded-xl border border-line bg-surface p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] uppercase tracking-wider text-zinc-500">
          {cards.length} flashcard{cards.length === 1 ? '' : 's'}
        </p>
        {deckList.length > 0 && (
          <span className="flex items-center gap-1.5">
            <select
              value={activeDeckId}
              onChange={(event) => setDeckId(event.target.value)}
              aria-label="Deck"
              className="rounded border border-line bg-surface-hover px-1.5 py-0.5 text-[11px] text-zinc-300"
            >
              {deckList.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void addToDeck()}
              disabled={added || createCard.isPending}
              className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {added ? 'Added' : 'Add to deck'}
            </button>
          </span>
        )}
      </div>
      <ul className="mt-2 space-y-1.5">
        {cards.map((card, index) => (
          <li key={index}>
            <button
              type="button"
              onClick={() => toggle(index)}
              aria-expanded={revealed.has(index)}
              className="w-full rounded-lg border border-line px-2.5 py-2 text-start transition-colors hover:bg-surface-hover"
            >
              <span className="block text-[12px] text-zinc-200">
                {card.front}
              </span>
              <span
                className={`mt-1 block text-[11px] leading-relaxed ${
                  revealed.has(index) ? 'text-nexus-200' : 'text-zinc-600'
                }`}
              >
                {revealed.has(index) ? card.back : 'Reveal'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function QuizWidget({ questions }: { questions: QuizItem[] }) {
  const [picked, setPicked] = useState<Record<number, number>>({});

  return (
    <section
      aria-label={`${questions.length} quiz questions`}
      className="mt-2 space-y-2"
    >
      {questions.map((question, index) => {
        const choice = picked[index];
        const answered = choice !== undefined;
        return (
          <div
            key={index}
            className="rounded-xl border border-line bg-surface p-3"
          >
            <p className="text-[12px] text-zinc-200">{question.question}</p>
            <ul className="mt-2 space-y-1">
              {question.options.map((option, optionIndex) => {
                const correct =
                  question.answer !== null && optionIndex === question.answer;
                const chosen = choice === optionIndex;
                return (
                  <li key={optionIndex}>
                    <button
                      type="button"
                      onClick={() =>
                        setPicked((previous) => ({
                          ...previous,
                          [index]: optionIndex,
                        }))
                      }
                      disabled={answered}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-start text-[11px] transition-colors ${
                        answered && correct
                          ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-200'
                          : answered && chosen
                            ? 'border-red-800/60 bg-red-950/25 text-red-200'
                            : 'border-line text-zinc-300 hover:bg-surface-hover'
                      } disabled:cursor-default`}
                    >
                      {option}
                    </button>
                  </li>
                );
              })}
            </ul>
            {answered && (
              <p
                role="status"
                className={`mt-1.5 text-[11px] ${
                  question.answer === null
                    ? 'text-zinc-500'
                    : choice === question.answer
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                }`}
              >
                {question.answer === null
                  ? 'No answer given — check your source.'
                  : choice === question.answer
                    ? 'Correct.'
                    : `Not quite — the answer is “${question.options[question.answer]}”.`}
                {question.explanation ? ` ${question.explanation}` : ''}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
