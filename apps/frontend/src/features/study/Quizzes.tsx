import { QUIZ_KIND_LABELS } from './constants';
import { useState } from 'react';
import type { QuizKind, QuizResult } from '@nexus/contracts';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

export function Quizzes({
  workspaceId,
  onStart,
}: {
  workspaceId: string;
  onStart: (quizId: string) => void;
}) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const quizzes = trpc.quiz.list.useQuery({ workspaceId });
  const documents = trpc.document.listByWorkspace.useQuery({ workspaceId });
  const [documentId, setDocumentId] = useState('');
  const [count, setCount] = useState('5');
  const [kinds, setKinds] = useState<Record<QuizKind, boolean>>({
    mcq: true,
    truefalse: true,
    short: false,
  });
  const selectedKinds = (Object.keys(kinds) as QuizKind[]).filter(
    (kind) => kinds[kind],
  );

  const generate = trpc.quiz.generate.useMutation({
    onSuccess: (quiz) => {
      toast.push({
        kind: 'success',
        message: `Quiz ready with ${quiz.questionCount} question${quiz.questionCount === 1 ? '' : 's'}.`,
      });
      void utils.quiz.list.invalidate({ workspaceId });
      onStart(quiz.id);
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Quiz failed: ${err.message}` }),
  });
  const [deletingQuiz, setDeletingQuiz] = useState<{
    id: string;
    title: string;
    attempts: number;
  } | null>(null);
  const remove = trpc.quiz.delete.useMutation({
    onSuccess: () => {
      setDeletingQuiz(null);
      void utils.quiz.list.invalidate({ workspaceId });
    },
  });
  // What this topic keeps getting wrong, aggregated across attempts.
  const weakSpots = trpc.quiz.weakSpots.useQuery({ workspaceId });
  const practise = trpc.quiz.practise.useMutation({
    onSuccess: ({ quizId }) => {
      void utils.quiz.list.invalidate({ workspaceId });
      onStart(quizId);
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Could not start: ${err.message}` }),
  });
  const weak = weakSpots.data ?? [];

  return (
    <div className="space-y-6">
      {weak.length > 0 && (
        <section
          aria-label="Weak spots"
          className="rounded-xl border border-amber-900/50 bg-amber-950/15 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-amber-200">
                Weak spots
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Questions you have answered wrong, most-missed first. A retry
                quiz counts here with the original.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                practise.mutate({
                  workspaceId,
                  questionIds: weak.map((spot) => spot.questionId),
                })
              }
              disabled={practise.isPending}
              className="rounded-lg bg-nexus-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-nexus-500 disabled:opacity-50"
            >
              {practise.isPending
                ? 'Building…'
                : `Practise these (${weak.length})`}
            </button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {weak.slice(0, 5).map((spot) => (
              <li
                key={spot.prompt}
                className="flex items-baseline justify-between gap-3 text-xs"
              >
                <span className="min-w-0 flex-1 truncate text-zinc-300">
                  {spot.prompt}
                </span>
                <span className="shrink-0 tabular-nums text-amber-300/80">
                  missed {spot.misses} of {spot.attempts}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
        <h3 className="text-sm font-semibold">Generate a quiz</h3>
        <p className="mt-1 text-xs text-zinc-500">
          Questions come from a document's indexed passages. Wrong answers
          become flashcards in your deck.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            aria-label="Quiz document"
            value={documentId}
            onChange={(event) => setDocumentId(event.target.value)}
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
            aria-label="Question count"
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(event) => setCount(event.target.value)}
            className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          />
          <button
            onClick={() =>
              generate.mutate({
                workspaceId,
                documentId,
                count: Math.min(20, Math.max(1, Number(count) || 5)),
                kinds: selectedKinds,
              })
            }
            disabled={
              !documentId || generate.isPending || selectedKinds.length === 0
            }
            className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
          >
            {generate.isPending ? 'Generating…' : 'Generate'}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-400">
          {(Object.keys(QUIZ_KIND_LABELS) as QuizKind[]).map((kind) => (
            <label key={kind} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={kinds[kind]}
                onChange={(event) =>
                  setKinds((prev) => ({
                    ...prev,
                    [kind]: event.target.checked,
                  }))
                }
                className="accent-nexus-600"
              />
              {QUIZ_KIND_LABELS[kind]}
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Your quizzes</h2>
        <ul className="mt-3 space-y-2">
          {quizzes.data?.map((quiz) => (
            <li
              key={quiz.id}
              className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{quiz.title}</p>
                <p className="text-xs text-zinc-500">
                  {quiz.questionCount} question
                  {quiz.questionCount === 1 ? '' : 's'} · {quiz.attempts}{' '}
                  attempt{quiz.attempts === 1 ? '' : 's'}
                  {quiz.bestScore != null
                    ? ` · best ${Math.round(quiz.bestScore * 100)}%`
                    : ''}
                </p>
              </div>
              <button
                onClick={() => onStart(quiz.id)}
                disabled={quiz.questionCount === 0}
                className="rounded-lg bg-nexus-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-nexus-500 disabled:opacity-40"
              >
                Start
              </button>
              <button
                onClick={() =>
                  setDeletingQuiz({
                    id: quiz.id,
                    title: quiz.title,
                    attempts: quiz.attempts,
                  })
                }
                aria-label={`Delete quiz: ${quiz.title}`}
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
              >
                ✕
              </button>
            </li>
          ))}
          {quizzes.data?.length === 0 && (
            <li className="text-xs text-zinc-600">
              No quizzes yet. Generate one from a document above.
            </li>
          )}
        </ul>
      </section>
      {deletingQuiz && (
        <ConfirmDialog
          label="Delete quiz"
          heading="Delete quiz"
          body={`Delete “${deletingQuiz.title}” and its ${deletingQuiz.attempts} attempt${deletingQuiz.attempts === 1 ? '' : 's'}? Weak spots from this quiz stay in the topic's history.`}
          confirmLabel="Delete quiz"
          pending={remove.isPending}
          onCancel={() => setDeletingQuiz(null)}
          onConfirm={() => remove.mutate({ quizId: deletingQuiz.id })}
        />
      )}
    </div>
  );
}

export function QuizRunner({
  quizId,
  onExit,
  onStartQuiz,
}: {
  quizId: string;
  onExit: () => void;
  /** Open another quiz in place (the "practise missed" retry). */
  onStartQuiz?: (quizId: string) => void;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const quiz = trpc.quiz.get.useQuery({ quizId });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const submit = trpc.quiz.submit.useMutation({
    onSuccess: (data) => {
      setResult(data);
      // A fresh attempt changes what the weak-spot list should say; without
      // this the list would show the result cached before the attempt.
      void utils.quiz.weakSpots.invalidate();
      void utils.tutor.today.invalidate();
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Submit failed: ${err.message}` }),
  });
  const retryMissed = trpc.quiz.retryMissed.useMutation({
    onSuccess: ({ quizId: next }) => {
      void utils.quiz.list.invalidate();
      setResult(null);
      setAnswers({});
      if (onStartQuiz) onStartQuiz(next);
      else onExit();
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Retry failed: ${err.message}` }),
  });

  if (quiz.isLoading) {
    return <p className="text-sm text-zinc-500">Loading quiz…</p>;
  }
  const questions = quiz.data?.questions ?? [];
  const answeredCount = questions.filter(
    (question) => (answers[question.id] ?? '').trim() !== '',
  ).length;

  if (result) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
          <p className="text-3xl font-bold">
            {Math.round(result.score * 100)}%
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {result.correct} of {result.total} correct
          </p>
          {result.cardsCreated > 0 && (
            <p className="mt-2 text-xs text-amber-300">
              {result.cardsCreated} mistake card
              {result.cardsCreated === 1 ? '' : 's'} added to your deck.
            </p>
          )}
        </div>
        <ul className="mt-4 space-y-2">
          {result.results.map((entry, index) => (
            <li
              key={entry.questionId}
              className={`rounded-xl border p-4 text-sm ${
                entry.correct
                  ? 'border-emerald-900/40 bg-emerald-950/10'
                  : 'border-red-900/40 bg-red-950/10'
              }`}
            >
              <p className="font-medium text-zinc-200">
                {index + 1}. {entry.prompt}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Your answer:{' '}
                <span
                  className={
                    entry.correct ? 'text-emerald-300' : 'text-red-300'
                  }
                >
                  {entry.yourAnswer || '—'}
                </span>
              </p>
              {!entry.correct && (
                <p className="text-xs text-zinc-400">
                  Correct:{' '}
                  <span className="text-emerald-300">
                    {entry.correctAnswer}
                  </span>
                </p>
              )}
              {entry.feedback && (
                <p className="mt-1 text-xs text-zinc-500">{entry.feedback}</p>
              )}
              {entry.explanation && (
                <p className="mt-1 text-xs text-zinc-500">
                  {entry.explanation}
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {(() => {
            // A retry of only the missed questions: the ones this attempt got
            // wrong, copied into a quiz of their own so its score means
            // something on its own.
            const missed = result.results
              .filter((entry) => !entry.correct)
              .map((entry) => entry.questionId);
            if (missed.length === 0 || missed.length === result.total) {
              return null;
            }
            return (
              <button
                onClick={() =>
                  retryMissed.mutate({ quizId, questionIds: missed })
                }
                disabled={retryMissed.isPending}
                className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-50"
              >
                {retryMissed.isPending
                  ? 'Building…'
                  : `Practise missed (${missed.length})`}
              </button>
            );
          })()}
          <button
            onClick={() => {
              setResult(null);
              setAnswers({});
            }}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            Retake
          </button>
          <button
            onClick={onExit}
            className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500"
          >
            Back to quizzes
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{quiz.data?.title}</h2>
        <button
          onClick={() => {
            if (answeredCount > 0) setConfirmCancel(true);
            else onExit();
          }}
          className="text-xs text-zinc-400 hover:text-zinc-200"
        >
          Cancel
        </button>
      </div>
      {questions.map((question, index) => {
        const promptId = `quiz-${question.id}-prompt`;
        return (
          <div
            key={question.id}
            className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
          >
            <p id={promptId} className="text-sm font-medium text-zinc-200">
              {index + 1}. {question.prompt}
            </p>
            <div className="mt-2">
              {question.kind === 'short' ? (
                <textarea
                  aria-labelledby={promptId}
                  value={answers[question.id] ?? ''}
                  onChange={(event) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [question.id]: event.target.value,
                    }))
                  }
                  rows={2}
                  placeholder="Your answer…"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
                />
              ) : (
                <fieldset aria-labelledby={promptId}>
                  <div className="space-y-1.5">
                    {(question.options ?? []).map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
                      >
                        <input
                          type="radio"
                          name={question.id}
                          checked={answers[question.id] === option}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [question.id]: option,
                            }))
                          }
                          className="accent-nexus-600"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-zinc-500" role="status">
        {answeredCount} of {questions.length} answered
        {answeredCount < questions.length
          ? ` · ${questions.length - answeredCount} still blank`
          : ''}
      </p>
      <button
        onClick={() =>
          submit.mutate({
            quizId,
            answers: questions.map((question) => ({
              questionId: question.id,
              answer: answers[question.id] ?? '',
            })),
          })
        }
        disabled={submit.isPending || questions.length === 0}
        className="w-full rounded-xl bg-nexus-600 px-4 py-3 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
      >
        {submit.isPending
          ? 'Grading…'
          : answeredCount < questions.length
            ? `Submit quiz (${questions.length - answeredCount} blank)`
            : 'Submit quiz'}
      </button>
      {confirmCancel && (
        <ConfirmDialog
          label="Discard quiz attempt"
          heading="Discard this attempt?"
          body="Your answers will not be saved and nothing is graded."
          confirmLabel="Discard answers"
          pending={false}
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => {
            setConfirmCancel(false);
            onExit();
          }}
        />
      )}
    </div>
  );
}
