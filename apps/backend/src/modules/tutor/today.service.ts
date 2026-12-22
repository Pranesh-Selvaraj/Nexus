import { and, desc, eq, gt, gte, sql } from 'drizzle-orm';

import type {
  TutorFeedbackInput,
  TutorFeeling,
  TutorToday,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  learningEvidence,
  tutorSnoozes,
} from '../../platform/db/schema/index.js';
import { recordEvidence } from '../learner/evidence.service.js';
import { getSessionMinutes } from '../learner/profile.service.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import { buildPlan, type PlannerTopic } from './planner.js';

/** How long "Not now" pauses a topic. */
export const SNOOZE_MINUTES = 120;

interface TopicRow {
  workspace_id: string;
  workspace_name: string;
  goal: string | null;
  due_count: number;
  recent_lapses: number;
}

interface WeakRow {
  workspace_id: string;
  checkable_weak: number;
}

/**
 * The learner's concrete next step, computed from the same per-member study
 * state that powers the dashboard:
 *
 * - due cards (card_states for this user)
 * - weak-spot questions that can be checked one at a time (quiz_attempts)
 * - cards rated Again in the last seven days
 * - a personal goal for the topic, when set
 * - the most recent session feedback (within 14 days) adjusts the session size
 * - "Not now" removes a topic for two hours
 *
 * Everything except the plan ordering is read live from the owning tables, so
 * topics that existed before the evidence ledger get a real plan immediately.
 */
export async function getToday(
  userId: string,
  now: Date = new Date(),
): Promise<TutorToday> {
  const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [sessionMinutes, topicResult, weakResult, feedbackRows, snoozeRows] =
    await Promise.all([
      getSessionMinutes(userId),
      db.execute(sql`
        SELECT w.id AS workspace_id, w.name AS workspace_name, g.goal,
          (
            SELECT COUNT(*)::int
            FROM flashcards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN card_states cs
              ON cs.card_id = c.id AND cs.user_id = ${userId}
            WHERE d.workspace_id = w.id
              AND NOT c.suspended
              AND COALESCE(cs.due_at, now()) <= now()
          ) AS due_count,
          (
            SELECT COUNT(*)::int
            FROM card_reviews r
            JOIN flashcards c ON c.id = r.card_id
            JOIN decks d ON d.id = c.deck_id
            WHERE d.workspace_id = w.id
              AND r.user_id = ${userId}
              AND r.rating = 1
              AND r.reviewed_at >= ${cutoff}
          ) AS recent_lapses
        FROM workspaces w
        LEFT JOIN topic_goals g
          ON g.workspace_id = w.id AND g.user_id = ${userId}
        WHERE w.user_id = ${userId} OR EXISTS (
          SELECT 1 FROM workspace_members m
          WHERE m.workspace_id = w.id AND m.user_id = ${userId}
        )
      `),
      db.execute(sql`
        SELECT agg.workspace_id, COUNT(*)::int AS checkable_weak
        FROM (
          SELECT q.workspace_id, r->>'prompt' AS prompt,
            (array_agg(qq.kind ORDER BY a.finished_at DESC))[1] AS kind
          FROM quiz_attempts a
          JOIN quizzes q ON q.id = a.quiz_id
          JOIN workspaces w ON w.id = q.workspace_id
          CROSS JOIN LATERAL jsonb_array_elements(a.results) AS r
          JOIN quiz_questions qq ON qq.id = (r->>'questionId')::uuid
          WHERE a.user_id = ${userId}
            AND a.results IS NOT NULL
            AND (w.user_id = ${userId} OR EXISTS (
              SELECT 1 FROM workspace_members m
              WHERE m.workspace_id = w.id AND m.user_id = ${userId}
            ))
          GROUP BY q.workspace_id, r->>'prompt'
          HAVING COUNT(*) FILTER (WHERE (r->>'correct')::boolean = false) > 0
        ) agg
        WHERE agg.kind <> 'short'
        GROUP BY agg.workspace_id
      `),
      db
        .select({
          workspaceId: learningEvidence.workspaceId,
          outcome: learningEvidence.outcome,
          createdAt: learningEvidence.createdAt,
        })
        .from(learningEvidence)
        .where(
          and(
            eq(learningEvidence.userId, userId),
            eq(learningEvidence.kind, 'session_feedback'),
            gte(
              learningEvidence.createdAt,
              new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
            ),
          ),
        )
        .orderBy(desc(learningEvidence.createdAt))
        .limit(200),
      db
        .select({
          workspaceId: tutorSnoozes.workspaceId,
          snoozedUntil: tutorSnoozes.snoozedUntil,
        })
        .from(tutorSnoozes)
        .where(
          and(
            eq(tutorSnoozes.userId, userId),
            gt(tutorSnoozes.snoozedUntil, now),
          ),
        ),
    ]);

  const topicRows = (topicResult as unknown as { rows: TopicRow[] }).rows;
  const weakCounts = new Map(
    (weakResult as unknown as { rows: WeakRow[] }).rows.map((row) => [
      row.workspace_id,
      Number(row.checkable_weak),
    ]),
  );

  // Newest first, so the first row seen per topic is the latest feedback.
  const feedbackByTopic = new Map<
    string,
    { feeling: TutorFeeling; createdAt: Date }
  >();
  for (const row of feedbackRows) {
    if (!feedbackByTopic.has(row.workspaceId)) {
      feedbackByTopic.set(row.workspaceId, {
        feeling: row.outcome as TutorFeeling,
        createdAt: new Date(row.createdAt),
      });
    }
  }

  const snoozedUntilByTopic = new Map(
    snoozeRows.map((row) => [
      row.workspaceId,
      new Date(row.snoozedUntil).toISOString(),
    ]),
  );

  const allTopics: PlannerTopic[] = topicRows.map((row) => ({
    workspaceId: row.workspace_id,
    workspaceName: row.workspace_name,
    goal: row.goal,
    dueCount: Number(row.due_count),
    checkableWeakSpots: weakCounts.get(row.workspace_id) ?? 0,
    recentLapses: Number(row.recent_lapses),
    lastFeedback: feedbackByTopic.get(row.workspace_id) ?? null,
  }));

  const activeTopics = allTopics.filter(
    (topic) => !snoozedUntilByTopic.has(topic.workspaceId),
  );
  const items = buildPlan({ topics: activeTopics, sessionMinutes, now });

  let pausedUntil: string | null = null;
  if (items.length === 0) {
    const pausedWork = allTopics
      .filter(
        (topic) =>
          snoozedUntilByTopic.has(topic.workspaceId) &&
          (topic.dueCount > 0 || topic.checkableWeakSpots > 0),
      )
      .map((topic) => snoozedUntilByTopic.get(topic.workspaceId)!)
      .sort();
    pausedUntil = pausedWork[0] ?? null;
  }

  return {
    generatedAt: now.toISOString(),
    sessionMinutes,
    items,
    pausedUntil,
  };
}

/** Pause one topic for two hours. The caller must be able to read it. */
export async function snoozeTopic(
  userId: string,
  workspaceId: string,
  now: Date = new Date(),
): Promise<{ pausedUntil: string }> {
  await assertWorkspaceAccess(userId, workspaceId, 'reader');
  const until = new Date(now.getTime() + SNOOZE_MINUTES * 60 * 1000);
  await db
    .insert(tutorSnoozes)
    .values({
      userId,
      workspaceId,
      snoozedUntil: until,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [tutorSnoozes.userId, tutorSnoozes.workspaceId],
      set: { snoozedUntil: until, updatedAt: now },
    });
  return { pausedUntil: until.toISOString() };
}

/** Clear every pause for this learner so the plan can suggest again now. */
export async function resumePlan(userId: string): Promise<void> {
  await db.delete(tutorSnoozes).where(eq(tutorSnoozes.userId, userId));
}

export async function recordSessionFeedback(
  userId: string,
  input: TutorFeedbackInput,
): Promise<{ saved: boolean }> {
  await assertWorkspaceAccess(userId, input.workspaceId, 'reader');
  await recordEvidence({
    userId,
    workspaceId: input.workspaceId,
    kind: 'session_feedback',
    outcome: input.feeling,
    detail: {
      cardsReviewed: input.cardsReviewed,
      questionsAnswered: input.questionsAnswered,
    },
  });
  return { saved: true };
}
