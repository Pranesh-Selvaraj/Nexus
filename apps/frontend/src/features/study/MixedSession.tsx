import { useEffect, useMemo, useState } from 'react';

import type { DueCard, ReviewRating, WeakSpot } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { isNetworkError, queueReview } from '../../platform/offline';
import { trpc } from '../../platform/trpc';
import { RATING_BUTTONS } from './constants';
import { TutorSessionFeedback } from './TutorSessionFeedback';

type Step =
  { kind: 'card'; card: DueCard } | { kind: 'question'; spot: WeakSpot };

/**
 * Mixed review: due cards and weak-spot questions in one run.
 *
 * The two kinds of practice are different evidence about the same topic — what
 * the schedule says you are about to forget and what you keep answering wrong —
 * so they alternate (card, question, card, …) rather than running as two phases.
 * Cards go through the normal review mutation; questions are checked by the
 * server one at a time and are NOT submitted as quiz attempts: the weak-spot
 * list is built from real attempts, and a drill in passing should not rewrite
 * quiz scores. Short-answer weak spots are left out — grading them needs the
 * model, which is what a full quiz submit is for.
 */
export function MixedSession({
  workspaceId,
  onDone,
  onHome,
  mode = 'mixed',
  cardLimit = 10,
  questionLimit,
}: {
  workspaceId: string;
  onDone: () => void;
  /** Present for a tutor session: returns to Home once the plan is finished. */
  onHome?: () => void;
  mode?: 'mixed' | 'tutor';
  /** Tutor plans promise exact counts; the runs must not outgrow them. */
  cardLimit?: number;
  questionLimit?: number;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const safeCardLimit = Math.max(0, Math.min(50, cardLimit));
  const dueQuery = trpc.study.cards.due.useQuery({
    workspaceId,
    limit: Math.max(1, safeCardLimit),
  });
  const weakQuery = trpc.quiz.weakSpots.useQuery({ workspaceId });
  const review = trpc.study.cards.review.useMutation();
  const check = trpc.quiz.check.useMutation();

  const [index, setIndex] = useState(0);
  const [cardStats, setCardStats] = useState({ reviewed: 0, missed: 0 });
  const [questionStats, setQuestionStats] = useState({
    answered: 0,
    right: 0,
  });
  const [revealed, setRevealed] = useState(false);
  const [questionState, setQuestionState] = useState<{
    picked: string;
    result: {
      correct: boolean;
      correctAnswer: string;
      explanation: string | null;
    };
  } | null>(null);

  // Built once both queries resolved: cards and questions alternate, and the
  // shorter list's tail follows the longer one's. A tutor plan caps both lists
  // at the counts it promised; an ordinary mixed session keeps its old limits.
  const steps: Step[] = useMemo(() => {
    const cards = (dueQuery.data ?? []).slice(0, safeCardLimit);
    const checkable = (weakQuery.data ?? []).filter(
      (spot) => spot.kind !== 'short',
    );
    const spots =
      questionLimit == null
        ? checkable
        : checkable.slice(0, Math.max(0, questionLimit));
    const out: Step[] = [];
    for (let i = 0; i < Math.max(cards.length, spots.length); i += 1) {
      if (cards[i]) out.push({ kind: 'card', card: cards[i]! });
      if (spots[i]) out.push({ kind: 'question', spot: spots[i]! });
    }
    return out;
  }, [dueQuery.data, weakQuery.data, safeCardLimit, questionLimit]);

  const step = steps[index];
  const loading = dueQuery.isLoading || weakQuery.isLoading;

  function rateCard(cardId: string, rating: ReviewRating): void {
    if (review.isPending) return;
    const finish = () => {
      setRevealed(false);
      setCardStats((prev) => ({
        reviewed: prev.reviewed + 1,
        missed: prev.missed + (rating === 'again' ? 1 : 0),
      }));
      setIndex((value) => value + 1);
    };
    if (!navigator.onLine) {
      queueReview(workspaceId, cardId, rating);
      finish();
      return;
    }
    review.mutate(
      { cardId, rating },
      {
        onSuccess: () => {
          finish();
          void utils.study.progress.invalidate({ workspaceId });
          void utils.study.decks.list.invalidate({ workspaceId });
          void utils.dashboard.overview.invalidate();
          void utils.tutor.today.invalidate();
        },
        onError: (error) => {
          if (isNetworkError(error)) {
            queueReview(workspaceId, cardId, rating);
            finish();
            toast.push({
              kind: 'info',
              message: 'Saved offline — this review syncs when you reconnect.',
            });
            return;
          }
          toast.push({ kind: 'error', message: error.message });
        },
      },
    );
  }

  function checkQuestion(spot: WeakSpot, answer: string): void {
    check.mutate(
      { questionId: spot.questionId, answer },
      {
        onSuccess: (result) => {
          setQuestionState({ picked: answer, result });
          void utils.tutor.today.invalidate();
        },
        onError: (error) =>
          toast.push({ kind: 'error', message: error.message }),
      },
    );
  }

  function finishQuestion(): void {
    if (questionState?.result.correct) {
      setQuestionStats((prev) => ({
        answered: prev.answered + 1,
        right: prev.right + 1,
      }));
    } else {
      setQuestionStats((prev) => ({ ...prev, answered: prev.answered + 1 }));
    }
    setQuestionState(null);
    setIndex((value) => value + 1);
  }

  // Same keyboard model as ReviewSession: Space reveals, 1–4 rate a revealed
  // card, number keys answer a question, Enter continues after the verdict.
  useEffect(() => {
    if (!step) return;
    const currentStep = step;
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (currentStep.kind === 'card') {
        if (event.code === 'Space' && !revealed) {
          event.preventDefault();
          setRevealed(true);
          return;
        }
        if (revealed) {
          const ratingIndex = ['1', '2', '3', '4'].indexOf(event.key);
          const rating = RATING_BUTTONS[ratingIndex]?.rating;
          if (rating) {
            event.preventDefault();
            rateCard(currentStep.card.id, rating);
          }
        }
        return;
      }
      if (questionState) {
        if (event.key === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          finishQuestion();
        }
        return;
      }
      const options =
        currentStep.spot.kind === 'truefalse'
          ? ['True', 'False']
          : (currentStep.spot.options ?? []);
      const optionIndex = Number(event.key) - 1;
      if (Number.isInteger(optionIndex) && options[optionIndex]) {
        event.preventDefault();
        const option = options[optionIndex]!;
        const value =
          currentStep.spot.kind === 'truefalse' ? option.toLowerCase() : option;
        if (!check.isPending) checkQuestion(currentStep.spot, value);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, revealed, questionState, check.isPending, review.isPending]);

  if (loading) {
    return <p className="text-sm text-zinc-500">Building your session…</p>;
  }

  if (!step) {
    const total = cardStats.reviewed + questionStats.answered;
    return (
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm text-zinc-300">
          {total === 0
            ? mode === 'tutor'
              ? 'You are all caught up — nothing is left from this plan.'
              : 'Nothing to review right now.'
            : `${mode === 'tutor' ? 'Tutor session' : 'Session'} complete — ${cardStats.reviewed} card${cardStats.reviewed === 1 ? '' : 's'} reviewed${
                cardStats.missed > 0 ? ` (${cardStats.missed} again)` : ''
              }, ${questionStats.answered} question${questionStats.answered === 1 ? '' : 's'}${
                questionStats.answered > 0
                  ? ` (${questionStats.right} right)`
                  : ''
              }.`}
        </p>
        {mode === 'tutor' && total > 0 && (
          <TutorSessionFeedback
            workspaceId={workspaceId}
            cardsReviewed={cardStats.reviewed}
            questionsAnswered={questionStats.answered}
          />
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {mode === 'tutor' && onHome && (
            <button
              type="button"
              onClick={onHome}
              className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
            >
              Back to Home
            </button>
          )}
          <button
            type="button"
            onClick={onDone}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            {mode === 'tutor' ? 'Practice dashboard' : 'Back to dashboard'}
          </button>
        </div>
      </div>
    );
  }

  const totalSteps = steps.length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          {mode === 'tutor' ? 'Tutor session' : 'Mixed review'} · {index + 1} of{' '}
          {totalSteps} · {step.kind === 'card' ? 'flashcard' : 'weak spot'}
        </p>
        <button
          type="button"
          onClick={onDone}
          className="text-xs text-zinc-500 hover:text-zinc-300"
        >
          End session
        </button>
      </div>

      {step.kind === 'card' && (
        <>
          <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
            <p className="text-lg text-zinc-100">{step.card.front}</p>
            {revealed && (
              <p className="mt-5 border-t border-zinc-800 pt-5 text-sm text-zinc-300">
                {step.card.back}
              </p>
            )}
          </div>
          {revealed ? (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RATING_BUTTONS.map((button, buttonIndex) => (
                <button
                  key={button.rating}
                  type="button"
                  onClick={() => rateCard(step.card.id, button.rating)}
                  className={`rounded-xl px-3 py-3 text-sm font-medium transition-colors ${button.className}`}
                >
                  {button.label}
                  <span className="mt-0.5 block text-[10px] opacity-70">
                    {buttonIndex + 1} · {step.card.intervals[button.rating]}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="mt-4 w-full rounded-xl bg-nexus-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
            >
              Show answer <span className="opacity-70">(space)</span>
            </button>
          )}
        </>
      )}

      {step.kind === 'question' && (
        <>
          <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <p className="text-[15px] font-medium text-zinc-100">
              {step.spot.prompt}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Weak spot — missed {step.spot.misses} of {step.spot.attempts}
            </p>
            {questionState === null && (
              <div className="mt-4 space-y-1.5">
                {(step.spot.kind === 'truefalse'
                  ? ['True', 'False']
                  : (step.spot.options ?? [])
                ).map((option, optionNumber) => {
                  const value =
                    step.spot.kind === 'truefalse'
                      ? option.toLowerCase()
                      : option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => checkQuestion(step.spot, value)}
                      disabled={check.isPending}
                      className="flex w-full items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-start text-sm text-zinc-200 transition-colors hover:border-nexus-500 hover:bg-surface-hover disabled:opacity-50"
                    >
                      <span className="text-[10px] text-zinc-600">
                        {optionNumber + 1}
                      </span>
                      {option}
                    </button>
                  );
                })}
              </div>
            )}
            {questionState && (
              <div role="status" className="mt-4 space-y-2">
                <p
                  className={`text-sm font-medium ${
                    questionState.result.correct
                      ? 'text-emerald-300'
                      : 'text-red-300'
                  }`}
                >
                  {questionState.result.correct
                    ? 'Correct.'
                    : `Not quite — the answer is “${
                        step.spot.kind === 'truefalse'
                          ? questionState.result.correctAnswer === 'true'
                            ? 'True'
                            : 'False'
                          : questionState.result.correctAnswer
                      }”.`}
                </p>
                {questionState.result.explanation && (
                  <p className="text-[12px] leading-relaxed text-zinc-400">
                    {questionState.result.explanation}
                  </p>
                )}
                <button
                  type="button"
                  onClick={finishQuestion}
                  className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500"
                >
                  Continue <span className="opacity-70">(enter)</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
