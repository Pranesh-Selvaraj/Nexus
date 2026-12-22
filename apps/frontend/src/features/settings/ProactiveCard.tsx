import { useMemo, useState } from 'react';

import {
  PROACTIVE_DEFAULTS,
  type TutorProactiveCheckResult,
  type TutorProactiveSettings,
} from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

function minuteToTime(minute: number): string {
  const value = ((Math.round(minute) % 1440) + 1440) % 1440;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function timeToMinute(value: string): number {
  const [hoursRaw, minutesRaw] = value.split(':');
  const hours = Number(hoursRaw ?? 0);
  const minutes = Number(minutesRaw ?? 0);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return Math.min(
    1439,
    Math.max(0, Math.floor(hours) * 60 + Math.floor(minutes)),
  );
}

function describeCheck(result: TutorProactiveCheckResult): string {
  switch (result.reason) {
    case 'delivered':
      return `Suggestion delivered to your bell: ${result.title ?? 'study suggestion'}`;
    case 'disabled':
      return 'Proactive suggestions are off.';
    case 'quiet_hours':
      return 'Quiet hours are active — no prompt was sent.';
    case 'daily_cap':
      return 'Today’s prompt limit is reached.';
    case 'cooldown':
      return 'A prompt was sent recently; waiting before the next one.';
    case 'snoozed':
      return 'Your topics are paused with Not now — no prompt was sent.';
    case 'no_plan':
      return 'Nothing is due right now — no prompt was sent.';
  }
}

/**
 * Proactive study prompts (phase 15c).
 *
 * The worker recalculates the deterministic plan and, when the cadence allows,
 * puts a quiet suggestion in the bell and on Home. There is no modal and no
 * auto-started session. "Check now" runs the exact same rules for this learner
 * so the cadence can be inspected without waiting for the schedule.
 */
export function ProactiveCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const settings = trpc.tutor.proactiveSettings.useQuery(undefined);
  const outcomes = trpc.tutor.outcomes.useQuery(undefined);
  const [lastResult, setLastResult] =
    useState<TutorProactiveCheckResult | null>(null);
  // Optimistic local copy so checkboxes and time inputs respond immediately;
  // the server response is still the source of truth on reload or error.
  const [draft, setDraft] = useState<TutorProactiveSettings | null>(null);
  const browserTimeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  const setSettings = trpc.tutor.setProactiveSettings.useMutation({
    onSuccess: () => void utils.tutor.proactiveSettings.invalidate(),
    onError: (error) => {
      setDraft(null);
      toast.push({ kind: 'error', message: error.message });
    },
  });
  const checkNow = trpc.tutor.proactiveCheck.useMutation({
    onSuccess: (result) => {
      setLastResult(result);
      void utils.notifications.list.invalidate();
      void utils.tutor.outcomes.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const current: TutorProactiveSettings = draft ??
    settings.data ?? {
      ...PROACTIVE_DEFAULTS,
    };
  const busy = settings.isLoading;

  function save(patch: Partial<TutorProactiveSettings>): void {
    const next: TutorProactiveSettings = {
      ...current,
      ...patch,
      timezone: browserTimeZone,
    };
    setDraft(next);
    setSettings.mutate(next);
  }

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-[12px] text-zinc-300">
        <input
          type="checkbox"
          aria-label="Proactive suggestions"
          checked={current.enabled}
          disabled={busy}
          onChange={(event) => save({ enabled: event.target.checked })}
          className="accent-violet-500"
        />
        Show a quiet study suggestion when a plan is ready
      </label>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-zinc-300">
        <label className="flex items-center gap-2">
          Daily prompt limit
          <select
            aria-label="Daily prompt limit"
            value={current.dailyCap}
            disabled={busy || !current.enabled}
            onChange={(event) => save({ dailyCap: Number(event.target.value) })}
            className="rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500 disabled:opacity-50"
          >
            {[1, 2, 3].map((cap) => (
              <option key={cap} value={cap}>
                {cap} per day
              </option>
            ))}
          </select>
        </label>
        <span className="flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1.5">
            Quiet from
            <input
              type="time"
              aria-label="Quiet hours start"
              value={minuteToTime(current.quietStartMinute)}
              disabled={busy || !current.enabled}
              onChange={(event) =>
                save({ quietStartMinute: timeToMinute(event.target.value) })
              }
              className="rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500 disabled:opacity-50"
            />
          </label>
          <label className="flex items-center gap-1.5">
            to
            <input
              type="time"
              aria-label="Quiet hours end"
              value={minuteToTime(current.quietEndMinute)}
              disabled={busy || !current.enabled}
              onChange={(event) =>
                save({ quietEndMinute: timeToMinute(event.target.value) })
              }
              className="rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500 disabled:opacity-50"
            />
          </label>
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Times use your browser’s timezone ({browserTimeZone}). Set the start and
        end equal to turn quiet hours off. At most one prompt is sent every two
        hours, and the daily cap is counted in your local calendar day. Prompts
        never open a modal or start a session — they only name the planned topic
        and link to it.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => checkNow.mutate()}
          disabled={checkNow.isPending}
          className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
        >
          {checkNow.isPending ? 'Checking…' : 'Check for a suggestion now'}
        </button>
        {lastResult && (
          <span role="status" className="text-[11px] text-zinc-400">
            {describeCheck(lastResult)}
          </span>
        )}
      </div>

      {outcomes.data && (
        <p className="text-[11px] leading-relaxed text-zinc-500">
          Last {outcomes.data.days} days, stored locally:{' '}
          {outcomes.data.promptsDelivered} prompt
          {outcomes.data.promptsDelivered === 1 ? '' : 's'} delivered ·{' '}
          {outcomes.data.plansStarted} plan
          {outcomes.data.plansStarted === 1 ? '' : 's'} started ·{' '}
          {outcomes.data.sessionsCompleted} session
          {outcomes.data.sessionsCompleted === 1 ? '' : 's'} completed ·{' '}
          {outcomes.data.nextDayReturns} next-day return
          {outcomes.data.nextDayReturns === 1 ? '' : 's'}.
        </p>
      )}
    </div>
  );
}
