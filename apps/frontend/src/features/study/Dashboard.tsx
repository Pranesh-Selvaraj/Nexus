import { useState } from 'react';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

export function Dashboard({
  workspaceId,
  onReview,
  onStudyNow,
  studyPending = false,
}: {
  workspaceId: string;
  onReview: () => void;
  /** Weak spots first, then due cards — one action for "what do I do now". */
  onStudyNow?: () => void;
  studyPending?: boolean;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const progress = trpc.study.progress.useQuery({ workspaceId });
  const cefr = trpc.language.cefr.get.useQuery({ workspaceId });
  const weakSpots = trpc.quiz.weakSpots.useQuery({ workspaceId });
  const goalQuery = trpc.tutor.goal.useQuery({ workspaceId });
  const [goalDraft, setGoalDraft] = useState<string | null>(null);
  const saveGoal = trpc.tutor.setGoal.useMutation({
    onSuccess: () => {
      setGoalDraft(null);
      void utils.tutor.goal.invalidate({ workspaceId });
      void utils.tutor.today.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const currentGoal = goalQuery.data?.goal ?? '';
  const goalValue = goalDraft ?? currentGoal;
  const goalChanged = goalValue.trim() !== currentGoal.trim();
  const data = progress.data;
  const weak = weakSpots.data ?? [];
  const dueNow = data?.dueNow ?? 0;
  const checkableWeak = weak.filter((spot) => spot.kind !== 'short').length;
  const history = data?.history ?? [];
  const historyMax = Math.max(1, ...history.map((day) => day.reviews));
  const historyTotal = history.reduce((sum, day) => sum + day.reviews, 0);
  const historyRecalled = history.reduce((sum, day) => sum + day.recalled, 0);

  const stats: { label: string; value: string }[] = [
    { label: 'Due now', value: String(dueNow) },
    { label: 'New cards', value: String(data?.newCards ?? 0) },
    {
      label: 'Reviews today',
      value: `${data?.reviewsToday ?? 0} / ${data?.dailyGoal ?? 20}`,
    },
    {
      label: 'Streak',
      value: `${data?.streakDays ?? 0} day${data?.streakDays === 1 ? '' : 's'}`,
    },
    {
      label: 'Retention (30d)',
      value:
        data?.retention30d == null
          ? '—'
          : `${Math.round(data.retention30d * 100)}%`,
    },
    { label: 'Cards added (7d)', value: String(data?.cardsAdded7d ?? 0) },
    { label: 'Weak spots', value: String(weak.length) },
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold">Today</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Review your due cards, then add more from any document or passage.
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          saveGoal.mutate({
            workspaceId,
            goal: goalValue.trim() || null,
          });
        }}
        className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3"
      >
        <label
          htmlFor={`topic-goal-${workspaceId}`}
          className="text-xs font-medium text-zinc-400"
        >
          Learning goal{' '}
          <span className="font-normal text-zinc-600">
            · private to you, optional
          </span>
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            id={`topic-goal-${workspaceId}`}
            value={goalValue}
            onChange={(event) => setGoalDraft(event.target.value)}
            maxLength={280}
            disabled={goalQuery.isLoading}
            placeholder="e.g. Pass the physiology exam in January"
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-nexus-500 focus:outline-none"
          />
          {goalChanged ? (
            <button
              type="submit"
              disabled={saveGoal.isPending}
              className="rounded-lg bg-nexus-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-50"
            >
              {saveGoal.isPending ? 'Saving…' : 'Save goal'}
            </button>
          ) : currentGoal ? (
            <button
              type="button"
              disabled={saveGoal.isPending}
              onClick={() => {
                setGoalDraft(null);
                saveGoal.mutate({ workspaceId, goal: null });
              }}
              className="rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100 disabled:opacity-50"
            >
              Clear
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-600">
          Your goal gives the tutor context when it chooses what to suggest
          next. Other members of a shared topic never see it.
        </p>
      </form>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3"
          >
            <p className="text-xs text-zinc-500">{stat.label}</p>
            <p className="mt-1 text-xl font-semibold text-zinc-100">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {data && (
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs text-zinc-400">
              Daily goal: {data.reviewsToday} of {data.dailyGoal} reviews
              {data.goalMet ? ' — done for today 🎉' : ''}
            </p>
            {data.streakAtRisk ? (
              <p className="text-[11px] text-amber-300">
                Review one card today to keep your {data.streakDays}-day streak.
              </p>
            ) : data.streakGraceUsed ? (
              <p className="text-[11px] text-zinc-500">
                One missed day in this streak was bridged by a grace day.
              </p>
            ) : null}
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800"
            role="img"
            aria-label={`Daily goal: ${data.reviewsToday} of ${data.dailyGoal} reviews`}
          >
            <div
              className={`h-full rounded-full transition-[width] ${
                data.goalMet ? 'bg-emerald-400/80' : 'bg-nexus-500/80'
              }`}
              style={{
                width: `${Math.min(100, Math.round((data.reviewsToday / data.dailyGoal) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {history.length > 0 && (
        <section
          aria-label="Review history"
          className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Last 14 days
            </h3>
            <p className="text-[11px] text-zinc-500">
              {historyTotal === 0
                ? 'No reviews yet'
                : `${historyTotal} review${historyTotal === 1 ? '' : 's'} · ${Math.round(
                    (historyRecalled / historyTotal) * 100,
                  )}% recalled`}
            </p>
          </div>
          <div className="mt-3 flex h-16 items-end gap-1">
            {history.map((day) => {
              const height =
                day.reviews === 0
                  ? 0
                  : Math.max(4, Math.round((day.reviews / historyMax) * 64));
              const recalledHeight =
                day.reviews === 0
                  ? 0
                  : Math.round((day.recalled / day.reviews) * height);
              return (
                <div
                  key={day.date}
                  role="img"
                  aria-label={`${day.date}: ${day.reviews} review${day.reviews === 1 ? '' : 's'}, ${day.recalled} recalled`}
                  title={`${day.date}: ${day.reviews} review${day.reviews === 1 ? '' : 's'}, ${day.recalled} recalled`}
                  className="flex flex-1 flex-col justify-end"
                >
                  {day.reviews === 0 ? (
                    <div className="h-0.5 w-full rounded bg-zinc-800" />
                  ) : (
                    <div
                      className="flex w-full flex-col justify-end overflow-hidden rounded-sm"
                      style={{ height }}
                    >
                      <div
                        className="w-full bg-amber-500/60"
                        style={{ height: height - recalledHeight }}
                      />
                      <div
                        className="w-full bg-emerald-500/70"
                        style={{ height: recalledHeight }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-zinc-600">
            <span>{history[0]?.date.slice(5)}</span>
            <span>{history[history.length - 1]?.date.slice(5)}</span>
          </div>
        </section>
      )}

      {cefr.data && (
        <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Language level
            </h3>
            <span className="rounded bg-nexus-600/20 px-2 py-0.5 text-sm font-semibold text-nexus-200">
              {cefr.data.overall}
            </span>
            {cefr.data.targetLanguage && (
              <span className="text-[11px] text-zinc-600">
                {cefr.data.targetLanguage}
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {cefr.data.skills.map((skill) => (
              <span
                key={skill.skill}
                title={
                  skill.evidence === 0
                    ? 'No practice recorded yet'
                    : `${skill.evidence} practice event(s) · ${Math.round(skill.score * 100)}%`
                }
                className="rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] capitalize text-zinc-300"
              >
                {skill.skill}{' '}
                <span className="font-semibold text-nexus-200">
                  {skill.level}
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {onStudyNow && (
          <button
            type="button"
            onClick={onStudyNow}
            disabled={studyPending || (dueNow === 0 && weak.length === 0)}
            className="rounded-lg bg-nexus-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
          >
            {studyPending
              ? 'Building your session…'
              : dueNow === 0 && weak.length === 0
                ? 'Nothing to study right now'
                : 'Study now'}
          </button>
        )}
        <button
          type="button"
          onClick={onReview}
          disabled={dueNow === 0}
          className="rounded-lg border border-zinc-700 px-5 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 disabled:opacity-40"
        >
          {dueNow === 0 ? 'Nothing due right now' : `Review cards (${dueNow})`}
        </button>
      </div>
      {(dueNow > 0 || weak.length > 0) && onStudyNow && (
        <p className="mt-2 text-[11px] text-zinc-500">
          {checkableWeak > 0 && dueNow > 0
            ? `Study now mixes ${checkableWeak} weak-spot question${checkableWeak === 1 ? '' : 's'} into ${dueNow} due card${dueNow === 1 ? '' : 's'}.`
            : weak.length > 0 && dueNow > 0
              ? `Study now runs your ${weak.length} weak-spot question${weak.length === 1 ? '' : 's'}, then ${dueNow} due card${dueNow === 1 ? '' : 's'}.`
              : weak.length > 0
                ? `Study now runs a quiz of your ${weak.length} weak-spot question${weak.length === 1 ? '' : 's'}.`
                : `Study now reviews the ${dueNow} due card${dueNow === 1 ? '' : 's'}.`}
        </p>
      )}
    </div>
  );
}
