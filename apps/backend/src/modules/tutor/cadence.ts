import type {
  TutorPlanItem,
  TutorProactiveSettings,
  TutorProactiveSkipReason,
} from '@nexus/contracts';

/**
 * Pure cadence rules for proactive tutor prompts (phase 15c).
 *
 * The worker recalculates the deterministic plan and asks these helpers whether
 * it is allowed to surface a non-blocking suggestion right now. Everything
 * here is timezone-aware and testable without a database or a clock.
 */

/** Minimum time between two proactive prompts, even when the daily cap allows more. */
export const PROACTIVE_MIN_GAP_MINUTES = 120;

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 80) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function safeTimeZone(timeZone: string): string {
  return isValidTimeZone(timeZone) ? timeZone : 'UTC';
}

/** Minutes since local midnight in the given IANA timezone (0–1439). */
export function clockMinutesInTimeZone(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTimeZone(timeZone),
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(
    parts.find((part) => part.type === 'minute')?.value ?? 0,
  );
  return (hour % 24) * 60 + minute;
}

/** Calendar date (`YYYY-MM-DD`) at the given timezone. */
export function localDateKey(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimeZone(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * True when local time is inside the quiet window. The window wraps midnight
 * when start > end (22:00–08:00); equal start and end means quiet hours are off.
 */
export function isWithinQuietHours(params: {
  now: Date;
  quietStartMinute: number;
  quietEndMinute: number;
  timeZone: string;
}): boolean {
  const start = ((params.quietStartMinute % 1440) + 1440) % 1440;
  const end = ((params.quietEndMinute % 1440) + 1440) % 1440;
  if (start === end) return false;
  const current = clockMinutesInTimeZone(params.now, params.timeZone);
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

export interface RecentPrompt {
  createdAt: Date;
}

/** Why the scheduler must not prompt right now, or null when it may. */
export function proactiveGateReason(params: {
  now: Date;
  settings: TutorProactiveSettings;
  recentPrompts: readonly RecentPrompt[];
}): Extract<
  TutorProactiveSkipReason,
  'disabled' | 'quiet_hours' | 'daily_cap' | 'cooldown'
> | null {
  const { now, settings, recentPrompts } = params;
  if (!settings.enabled) return 'disabled';
  if (
    isWithinQuietHours({
      now,
      quietStartMinute: settings.quietStartMinute,
      quietEndMinute: settings.quietEndMinute,
      timeZone: settings.timezone,
    })
  ) {
    return 'quiet_hours';
  }
  const today = localDateKey(now, settings.timezone);
  const promptsToday = recentPrompts.filter(
    (prompt) => localDateKey(prompt.createdAt, settings.timezone) === today,
  ).length;
  if (promptsToday >= settings.dailyCap) return 'daily_cap';
  const latest = recentPrompts.reduce<Date | null>(
    (max, prompt) =>
      max == null || prompt.createdAt.getTime() > max.getTime()
        ? prompt.createdAt
        : max,
    null,
  );
  if (
    latest &&
    now.getTime() - latest.getTime() < PROACTIVE_MIN_GAP_MINUTES * 60 * 1000
  ) {
    return 'cooldown';
  }
  return null;
}

export type ProactiveDecision =
  | { kind: 'send'; item: TutorPlanItem }
  | { kind: 'skip'; reason: TutorProactiveSkipReason };

/**
 * Decide whether to send a proactive suggestion from the freshly recalculated
 * plan. Snoozed topics are already excluded by `getToday`; when nothing else
 * has work it reports `snoozed` (a pause is still in effect) or `no_plan`.
 */
export function evaluateProactive(params: {
  now: Date;
  settings: TutorProactiveSettings;
  recentPrompts: readonly RecentPrompt[];
  plan: {
    items: readonly TutorPlanItem[];
    pausedUntil: string | null;
  };
}): ProactiveDecision {
  const gate = proactiveGateReason(params);
  if (gate) return { kind: 'skip', reason: gate };
  const item = params.plan.items[0];
  if (!item) {
    return {
      kind: 'skip',
      reason: params.plan.pausedUntil ? 'snoozed' : 'no_plan',
    };
  }
  return { kind: 'send', item };
}

/** The bell notification text and link for a plan item. */
export function formatProactivePrompt(item: TutorPlanItem): {
  title: string;
  body: string;
  href: string;
} {
  const pieces: string[] = [];
  if (item.questions > 0) {
    pieces.push(
      `${item.questions} weak-spot question${item.questions === 1 ? '' : 's'}`,
    );
  }
  if (item.cards > 0) {
    pieces.push(`${item.cards} due card${item.cards === 1 ? '' : 's'}`);
  }
  const work = pieces.length > 0 ? pieces.join(' + ') : 'a short session';
  return {
    title: `Ready when you are: ${item.workspaceName}`,
    body: `${work} · about ${item.minutes} min. ${item.reason} Nothing starts until you press Start.`,
    href: `/topics/${item.workspaceId}/practice`,
  };
}

function nextCalendarDate(key: string): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * How many proactive prompts were followed by learner activity on the next
 * local calendar day. Counts prompts, not days, so the denominator matches
 * promptsDelivered.
 */
export function countNextDayReturns(params: {
  promptTimes: readonly Date[];
  activityTimes: readonly Date[];
  timeZone: string;
}): number {
  const activeDays = new Set(
    params.activityTimes.map((time) => localDateKey(time, params.timeZone)),
  );
  let count = 0;
  for (const promptTime of params.promptTimes) {
    const promptDay = localDateKey(promptTime, params.timeZone);
    if (activeDays.has(nextCalendarDate(promptDay))) count += 1;
  }
  return count;
}
