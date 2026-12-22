import { and, desc, eq, gte, isNull } from 'drizzle-orm';

import type {
  TutorOutcomes,
  TutorPlanStartedInput,
  TutorProactiveCheckResult,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  learningEvidence,
  notifications,
  users,
} from '../../platform/db/schema/index.js';
// Evidence rows for outcomes come from the append-only learner ledger.
import { sanitizeForLog } from '../../shared/sanitize.js';
import { recordEvidenceBestEffort } from '../learner/evidence.service.js';
import { getProactiveSettings } from '../learner/profile.service.js';
import { notify } from '../notifications/service.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import {
  countNextDayReturns,
  evaluateProactive,
  formatProactivePrompt,
  proactiveGateReason,
  type RecentPrompt,
} from './cadence.js';
import { getToday } from './today.service.js';

/** How far back we look for recent prompt timestamps (covers caps/cooldown). */
const RECENT_PROMPT_WINDOW_MS = 48 * 60 * 60 * 1000;

async function recentTutorPrompts(
  userId: string,
  now: Date,
): Promise<RecentPrompt[]> {
  const rows = await db
    .select({ createdAt: notifications.createdAt })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.kind, 'tutor'),
        gte(
          notifications.createdAt,
          new Date(now.getTime() - RECENT_PROMPT_WINDOW_MS),
        ),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(20);
  return rows.map((row) => ({ createdAt: new Date(row.createdAt) }));
}

/**
 * One proactive check for one learner: recalculate the plan, apply quiet
 * hours, daily cap, cooldown and snooze rules, then deliver a non-blocking
 * bell notification (and the Home banner reads that same notification). Never
 * starts a session or opens a modal.
 */
export async function checkProactiveForUser(
  userId: string,
  now: Date = new Date(),
): Promise<TutorProactiveCheckResult> {
  const settings = await getProactiveSettings(userId);
  const recent = await recentTutorPrompts(userId, now);
  const gate = proactiveGateReason({ now, settings, recentPrompts: recent });
  if (gate) return { delivered: false, reason: gate };

  const plan = await getToday(userId, now);
  const decision = evaluateProactive({
    now,
    settings,
    recentPrompts: recent,
    plan,
  });
  if (decision.kind === 'skip') {
    return { delivered: false, reason: decision.reason };
  }

  const prompt = formatProactivePrompt(decision.item);
  await notify({
    userIds: [userId],
    kind: 'tutor',
    title: prompt.title,
    body: prompt.body,
    href: prompt.href,
  });
  await recordEvidenceBestEffort({
    userId,
    workspaceId: decision.item.workspaceId,
    kind: 'proactive_prompt',
    outcome: 'delivered',
    detail: {
      title: prompt.title,
      cards: decision.item.cards,
      questions: decision.item.questions,
      minutes: decision.item.minutes,
    },
  });
  return {
    delivered: true,
    reason: 'delivered',
    workspaceId: decision.item.workspaceId,
    title: prompt.title,
  };
}

export interface ProactiveRunResult {
  checked: number;
  prompted: number;
  skipped: number;
  errors: number;
}

/**
 * Scheduled worker entry point: walk active accounts and run one check each.
 * One account's failure never stops the others; results are counts, not logs
 * of personal data.
 */
export async function runProactiveTutor(
  now: Date = new Date(),
): Promise<ProactiveRunResult> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(isNull(users.disabledAt));
  const result: ProactiveRunResult = {
    checked: 0,
    prompted: 0,
    skipped: 0,
    errors: 0,
  };
  for (const row of rows) {
    result.checked += 1;
    try {
      const outcome = await checkProactiveForUser(row.id, now);
      if (outcome.delivered) result.prompted += 1;
      else result.skipped += 1;
    } catch (error) {
      result.errors += 1;
      console.warn('[tutor] proactive check failed:', sanitizeForLog(error));
    }
  }
  return result;
}

/** Record plan acceptance (the learner pressed Start on a plan). */
export async function recordPlanStarted(
  userId: string,
  input: TutorPlanStartedInput,
): Promise<{ saved: boolean }> {
  await assertWorkspaceAccess(userId, input.workspaceId, 'reader');
  await recordEvidenceBestEffort({
    userId,
    workspaceId: input.workspaceId,
    kind: 'plan_started',
    outcome: 'started',
    detail: {
      cards: input.cards,
      questions: input.questions,
      minutes: input.minutes,
    },
  });
  return { saved: true };
}

/**
 * Local outcome summary for the learner, read from the same evidence ledger
 * the tutor writes. No third-party analytics and no engagement scoring.
 */
export async function getTutorOutcomes(
  userId: string,
  days = 14,
  now: Date = new Date(),
): Promise<TutorOutcomes> {
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({
      kind: learningEvidence.kind,
      createdAt: learningEvidence.createdAt,
    })
    .from(learningEvidence)
    .where(
      and(
        eq(learningEvidence.userId, userId),
        gte(learningEvidence.createdAt, since),
      ),
    )
    .orderBy(desc(learningEvidence.createdAt))
    .limit(5000);

  const timezone = (await getProactiveSettings(userId)).timezone;
  const promptTimes: Date[] = [];
  const activityTimes: Date[] = [];
  let plansStarted = 0;
  let sessionsCompleted = 0;
  for (const row of rows) {
    const at = new Date(row.createdAt);
    if (row.kind === 'proactive_prompt') {
      promptTimes.push(at);
      continue;
    }
    activityTimes.push(at);
    if (row.kind === 'plan_started') plansStarted += 1;
    if (row.kind === 'session_feedback') sessionsCompleted += 1;
  }
  return {
    days,
    promptsDelivered: promptTimes.length,
    plansStarted,
    sessionsCompleted,
    nextDayReturns: countNextDayReturns({
      promptTimes,
      activityTimes,
      timeZone: timezone,
    }),
  };
}
