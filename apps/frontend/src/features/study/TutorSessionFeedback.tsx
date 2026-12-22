import { useState } from 'react';

import type { TutorFeeling } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

const OPTIONS: { feeling: TutorFeeling; label: string }[] = [
  { feeling: 'too_hard', label: 'Too hard' },
  { feeling: 'just_right', label: 'Just right' },
  { feeling: 'too_easy', label: 'Too easy' },
  { feeling: 'not_useful', label: 'Not useful' },
];

/**
 * One tap after a tutor session. The answer is learning evidence, not a mood
 * score: "too hard" shortens the next plan for this topic and "too easy"
 * lengthens it, within limits the planner owns.
 */
export function TutorSessionFeedback({
  workspaceId,
  cardsReviewed,
  questionsAnswered,
}: {
  workspaceId: string;
  cardsReviewed: number;
  questionsAnswered: number;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [chosen, setChosen] = useState<TutorFeeling | null>(null);
  const feedback = trpc.tutor.feedback.useMutation({
    onSuccess: (_result, variables) => {
      setChosen(variables.feeling);
      void utils.tutor.today.invalidate();
    },
    onError: (error) =>
      toast.push({
        kind: 'error',
        message: `Could not save feedback: ${error.message}`,
      }),
  });

  if (chosen) {
    return (
      <p role="status" className="mt-4 text-xs text-emerald-300">
        Saved — your next plan will use this.
      </p>
    );
  }

  return (
    <div className="mt-5">
      <p className="text-xs font-medium text-zinc-400">How did that feel?</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {OPTIONS.map((option) => (
          <button
            key={option.feeling}
            type="button"
            disabled={feedback.isPending}
            onClick={() =>
              feedback.mutate({
                workspaceId,
                feeling: option.feeling,
                cardsReviewed,
                questionsAnswered,
              })
            }
            className="rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-surface-hover hover:text-zinc-100 disabled:opacity-50"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
