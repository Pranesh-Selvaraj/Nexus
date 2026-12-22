import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type {
  SourceLane,
  TeachbackAttempt,
  TeachbackEvaluation,
} from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { LaneBadge } from '../research/LaneBadge';

type LaneMode = 'all' | SourceLane;

function LaneModeSelect({
  value,
  onChange,
  disabled,
}: {
  value: LaneMode;
  onChange: (next: LaneMode) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
      Evidence lanes
      <select
        aria-label="Teach-back evidence lanes"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as LaneMode)}
        className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-zinc-300 outline-none focus:border-nexus-500 disabled:opacity-50"
      >
        <option value="all">All sources</option>
        <option value="learner">My sources only</option>
        <option value="researched">Researched only</option>
      </select>
    </label>
  );
}

function CitationRefs({
  numbers,
  attempt,
}: {
  numbers: number[];
  attempt: TeachbackAttempt;
}) {
  if (numbers.length === 0) return null;
  return (
    <span className="ms-1 inline-flex flex-wrap gap-1 align-baseline">
      {numbers.map((number) => {
        const source = attempt.sources.find(
          (item) => (item.citationNumber ?? 0) === number,
        );
        return (
          <span
            key={number}
            title={source ? `Source ${number}: ${source.title}` : undefined}
            className="rounded bg-nexus-600/15 px-1 font-mono text-[10px] text-nexus-300"
          >
            [{number}]
          </span>
        );
      })}
    </span>
  );
}

function EvaluationView({
  attempt,
  evaluation,
  onUseFollowUp,
  onGapsToCards,
  creatingCards,
}: {
  attempt: TeachbackAttempt;
  evaluation: TeachbackEvaluation;
  onUseFollowUp: (question: string) => void;
  onGapsToCards: () => void;
  creatingCards: boolean;
}) {
  const fixable = evaluation.gaps.length + evaluation.misconceptions.length;
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">
              Teach-back feedback
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-zinc-300">
              {evaluation.summary}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-emerald-300">
              {evaluation.covered.length} covered
            </span>
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300">
              {evaluation.gaps.length} gap
              {evaluation.gaps.length === 1 ? '' : 's'}
            </span>
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-red-300">
              {evaluation.misconceptions.length} misconception
              {evaluation.misconceptions.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section aria-label="What you got right">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              What you got right
            </h4>
            {evaluation.covered.length === 0 ? (
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                No points from the sources were clearly covered yet. Use the
                gaps below to revise.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {evaluation.covered.map((item, index) => (
                  <li
                    key={`${item.point}-${index}`}
                    className="rounded-lg border border-emerald-900/40 bg-emerald-950/20 px-3 py-2"
                  >
                    <p className="text-xs font-medium text-zinc-100">
                      {item.point}
                      <CitationRefs
                        numbers={item.citationNumbers}
                        attempt={attempt}
                      />
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                      {item.evidence}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="What is missing">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              What is missing
            </h4>
            {evaluation.gaps.length === 0 ? (
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                No gaps found against the sources for this explanation.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {evaluation.gaps.map((gap, index) => (
                  <li
                    key={`${gap.point}-${index}`}
                    className="rounded-lg border border-amber-900/40 bg-amber-950/20 px-3 py-2"
                  >
                    <p className="text-xs font-medium text-zinc-100">
                      {gap.point}
                      <CitationRefs
                        numbers={gap.citationNumbers}
                        attempt={attempt}
                      />
                    </p>
                    {gap.whyItMatters && (
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                        {gap.whyItMatters}
                      </p>
                    )}
                    {gap.hint && (
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                        Hint: {gap.hint}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {evaluation.misconceptions.length > 0 && (
          <section aria-label="Misconceptions to fix" className="mt-4">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-red-400">
              Misconceptions to fix
            </h4>
            <ul className="mt-2 space-y-2">
              {evaluation.misconceptions.map((item, index) => (
                <li
                  key={`${item.claim}-${index}`}
                  className="rounded-lg border border-red-900/40 bg-red-950/20 px-3 py-2"
                >
                  <p className="text-xs font-medium text-zinc-100">
                    You wrote:{' '}
                    <span className="font-normal text-zinc-300">
                      {item.claim}
                    </span>
                    <CitationRefs
                      numbers={item.citationNumbers}
                      attempt={attempt}
                    />
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    Correction: {item.correction}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {fixable > 0 && (
            <button
              type="button"
              onClick={onGapsToCards}
              disabled={creatingCards}
              className="rounded-lg bg-nexus-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {creatingCards
                ? 'Creating cards…'
                : `Turn gaps into flashcards (${fixable})`}
            </button>
          )}
        </div>
      </div>

      {evaluation.generalKnowledge && (
        <section
          aria-label="Beyond your sources"
          className="rounded-xl border border-dashed border-line bg-surface/50 px-4 py-3"
        >
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Beyond your sources — general knowledge
          </h4>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {evaluation.generalKnowledge}
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
            This part is not supported by your topic sources; use it as
            background, not as cited evidence.
          </p>
        </section>
      )}

      {evaluation.followUpQuestions.length > 0 && (
        <section aria-label="Follow-up questions">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Follow-up questions to close the gaps
          </h4>
          <ul className="mt-2 space-y-1.5">
            {evaluation.followUpQuestions.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  onClick={() => onUseFollowUp(question)}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-start text-xs text-zinc-300 transition-colors hover:border-nexus-700/60 hover:bg-surface-hover hover:text-zinc-100"
                >
                  {question}
                  <span className="ms-2 text-[10px] text-nexus-300">
                    Use as next concept →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {attempt.sources.length > 0 && (
        <section aria-label="Grading sources">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Sources used for this check
          </h4>
          <ol className="mt-2 space-y-1.5">
            {attempt.sources.map((source, index) => (
              <li
                key={source.id}
                className="rounded-lg border border-line bg-surface px-3 py-2"
              >
                <details>
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-xs text-zinc-300">
                    <span className="font-mono text-[10px] text-nexus-300">
                      [{source.citationNumber ?? index + 1}]
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {source.title}
                    </span>
                    <LaneBadge lane={source.lane} />
                    {source.page != null && (
                      <span className="shrink-0 text-[10px] text-zinc-600">
                        p.{source.page}
                      </span>
                    )}
                  </summary>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                    {source.content}
                  </p>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/**
 * Teach-back (Milestone 2, issue #111): explain a concept in your own words
 * and get grounded feedback against the chosen evidence lane. Every graded
 * attempt is stored as learning evidence; gaps can become ordinary flashcards.
 */
export function TeachBack({ workspaceId }: { workspaceId: string }) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const suggestions = trpc.teachback.suggestions.useQuery({ workspaceId });
  const history = trpc.teachback.history.useQuery({ workspaceId });
  const [concept, setConcept] = useState('');
  const [explanation, setExplanation] = useState('');
  const [laneMode, setLaneMode] = useState<LaneMode>('all');
  const [attempt, setAttempt] = useState<TeachbackAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const explanationRef = useRef<HTMLTextAreaElement>(null);

  const grade = trpc.teachback.grade.useMutation({
    onSuccess: (result) => {
      setAttempt(result);
      setError(null);
      void utils.teachback.history.invalidate({ workspaceId });
    },
    onError: (err) => setError(err.message),
  });
  const gapsToCards = trpc.teachback.gapsToCards.useMutation({
    onSuccess: (result) => {
      toast.push({
        kind: 'success',
        message: `Created ${result.created} flashcard${result.created === 1 ? '' : 's'} in Practice → Decks.`,
      });
      void utils.study.decks.list.invalidate({ workspaceId });
      void utils.study.progress.invalidate({ workspaceId });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Cards failed: ${err.message}` }),
  });

  const prompts = useMemo(
    () => suggestions.data?.prompts ?? [],
    [suggestions.data],
  );
  const canSubmit =
    concept.trim().length >= 3 && explanation.trim().length >= 10;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || grade.isPending) return;
    setError(null);
    grade.mutate({
      workspaceId,
      concept: concept.trim(),
      explanation: explanation.trim(),
      ...(laneMode === 'all' ? {} : { sourceLanes: [laneMode] }),
    });
  }

  function useFollowUp(question: string) {
    setConcept(question);
    setExplanation('');
    setError(null);
    requestAnimationFrame(() => explanationRef.current?.focus());
  }

  function openHistoryAttempt(previous: TeachbackAttempt) {
    setAttempt(previous);
    setConcept(previous.concept);
    setExplanation(previous.explanation);
    setLaneMode(previous.lanes.length === 1 ? previous.lanes[0]! : 'all');
    setError(null);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-100">
              Teach-back
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Explain a concept in your own words. Nexus grades only against
              passages from the evidence lane you choose, then shows what you
              covered, what is missing and what to fix.
            </p>
          </div>
          <LaneModeSelect
            value={laneMode}
            onChange={setLaneMode}
            disabled={grade.isPending}
          />
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="teachback-concept"
              className="mb-1 block text-xs font-medium text-zinc-300"
            >
              Concept to explain
            </label>
            <input
              id="teachback-concept"
              value={concept}
              onChange={(event) => setConcept(event.target.value)}
              placeholder="e.g. How does hybrid retrieval work?"
              disabled={grade.isPending}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-nexus-500 focus:ring-2 focus:ring-nexus-500/15 disabled:opacity-60"
            />
          </div>

          {prompts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-wide text-zinc-500">
                Suggested
              </span>
              {prompts.map((suggestion) => (
                <button
                  key={suggestion.prompt}
                  type="button"
                  onClick={() => setConcept(suggestion.prompt)}
                  disabled={grade.isPending}
                  title={
                    suggestion.sourceTitle
                      ? `From ${suggestion.sourceTitle}`
                      : 'From a question you keep missing'
                  }
                  className="max-w-full truncate rounded-full border border-line px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:border-nexus-700/60 hover:bg-surface-hover hover:text-zinc-200 disabled:opacity-50"
                >
                  {suggestion.prompt}
                </button>
              ))}
            </div>
          )}

          <div>
            <label
              htmlFor="teachback-explanation"
              className="mb-1 block text-xs font-medium text-zinc-300"
            >
              Your explanation
            </label>
            <textarea
              id="teachback-explanation"
              ref={explanationRef}
              rows={7}
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              placeholder="Write it as if you were teaching someone else. Use your own words; no notes needed."
              disabled={grade.isPending}
              className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-nexus-500 focus:ring-2 focus:ring-nexus-500/15 disabled:opacity-60"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-zinc-500">
              {explanation.trim().length < 10
                ? 'Write at least a sentence so there is something to grade.'
                : 'Only the selected evidence lane is searched; unrelated material is never used.'}
            </p>
            <button
              type="submit"
              disabled={!canSubmit || grade.isPending}
              className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {grade.isPending
                ? 'Checking your explanation…'
                : 'Check my explanation'}
            </button>
          </div>
        </form>
      </section>

      {attempt && attempt.status === 'insufficient' && (
        <section
          aria-label="Teach-back result"
          className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-4"
        >
          <h3 className="text-sm font-semibold text-amber-200">
            Not enough evidence to grade that
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {attempt.message ??
              'No matching sources were found in that evidence lane.'}
          </p>
        </section>
      )}

      {attempt && attempt.status === 'graded' && attempt.evaluation && (
        <section aria-label="Teach-back result" aria-live="polite">
          <EvaluationView
            attempt={attempt}
            evaluation={attempt.evaluation}
            onUseFollowUp={useFollowUp}
            onGapsToCards={() => gapsToCards.mutate({ attemptId: attempt.id })}
            creatingCards={gapsToCards.isPending}
          />
        </section>
      )}

      {(history.data?.attempts.length ?? 0) > 0 && (
        <section aria-label="Recent teach-backs">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Recent explanations
          </h3>
          <ul className="mt-2 space-y-1.5">
            {history.data?.attempts.slice(0, 5).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openHistoryAttempt(item)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-start text-xs text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  <span className="min-w-0 truncate">{item.concept}</span>
                  <span className="shrink-0 text-[10px] text-zinc-500">
                    {item.status === 'insufficient'
                      ? 'insufficient sources'
                      : `${item.evaluation?.covered.length ?? 0} covered · ${item.evaluation?.gaps.length ?? 0} gap${item.evaluation?.gaps.length === 1 ? '' : 's'}`}{' '}
                    · {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
