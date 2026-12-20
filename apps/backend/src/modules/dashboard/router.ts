import { sql } from 'drizzle-orm';

import type {
  DashboardOverview,
  DashboardRecentDocument,
  DashboardTopic,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { evaluateStreak } from '../study/fsrs.service.js';
import {
  getSettingBoolean,
  getSettingNumber,
} from '../settings/settings.service.js';

interface TopicRow {
  id: string;
  name: string;
  description: string | null;
  document_count: number;
  due_count: number;
  processing_count: number;
  weak_spots: number;
  last_activity: Date | null;
  role: string | null;
}

interface RecentRow {
  id: string;
  workspace_id: string;
  workspace_name: string;
  title: string;
  file_type: string | null;
  status: DashboardRecentDocument['status'];
  created_at: Date;
}

/**
 * The universal dashboard (learning portal): one aggregate view across every
 * topic the user owns, so the app opens with "what should I learn next?"
 * instead of an empty chat.
 */
export const dashboardRouter = t.router({
  overview: protectedProcedure.query(
    async ({ ctx }): Promise<DashboardOverview> => {
      const topicsResult = await db.execute(
        sql`
          SELECT w.id, w.name, w.description,
            COUNT(d.id) FILTER (WHERE d.status <> 'deleted')::int AS document_count,
            COUNT(d.id) FILTER (WHERE d.status = 'processing')::int AS processing_count,
            (
              -- Per-member: the caller's own scheduling, not the topic's
              -- aggregate (ADR 0008).
              SELECT COUNT(*)::int
              FROM flashcards c
              JOIN decks ck ON ck.id = c.deck_id
              LEFT JOIN card_states cs
                ON cs.card_id = c.id AND cs.user_id = ${ctx.user.id}
              WHERE ck.workspace_id = w.id
                AND NOT c.suspended
                AND COALESCE(cs.due_at, now()) <= now()
            ) AS due_count,
            (
              -- What this topic keeps getting wrong: prompts with at least one
              -- wrong answer, grouped by prompt so retries count with the
              -- original. Same rule as quiz.weakSpots, rolled up per topic.
              SELECT COUNT(*)::int FROM (
                SELECT 1
                FROM quiz_attempts a
                JOIN quizzes q ON q.id = a.quiz_id
                CROSS JOIN LATERAL jsonb_array_elements(a.results) AS r
                WHERE q.workspace_id = w.id
                  AND a.user_id = ${ctx.user.id}
                  AND a.results IS NOT NULL
                GROUP BY r->>'prompt'
                HAVING COUNT(*) FILTER (WHERE (r->>'correct')::boolean = false) > 0
              ) weak
            ) AS weak_spots,
            MAX(d.updated_at) AS last_activity,
            -- The gallery shows the same actions per card as the rail, and
            -- deleting is owner-only, so the caller's role has to travel.
            CASE WHEN w.user_id = ${ctx.user.id} THEN 'owner'
                 ELSE (SELECT m.role FROM workspace_members m
                       WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id})
            END AS role
          FROM workspaces w
          LEFT JOIN documents d ON d.workspace_id = w.id
          WHERE (w.user_id = ${ctx.user.id} OR EXISTS (
            SELECT 1 FROM workspace_members m
            WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id}
          ))
          GROUP BY w.id, w.name, w.description
          ORDER BY MAX(d.updated_at) DESC NULLS LAST, w.created_at DESC
        `,
      );
      const topicRows = (topicsResult as unknown as { rows: TopicRow[] }).rows;

      const topics: DashboardTopic[] = topicRows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        documentCount: Number(row.document_count),
        dueCount: Number(row.due_count),
        weakSpots: Number(row.weak_spots),
        processingCount: Number(row.processing_count),
        role: (row.role ?? 'reader') as DashboardTopic['role'],
        lastActivityAt: row.last_activity
          ? new Date(row.last_activity).toISOString()
          : null,
      }));

      const recentResult = await db.execute(
        sql`
          SELECT d.id, d.workspace_id, w.name AS workspace_name, d.title,
                 d.file_type, d.status, d.created_at
          FROM documents d
          JOIN workspaces w ON w.id = d.workspace_id
          WHERE (w.user_id = ${ctx.user.id} OR EXISTS (
            SELECT 1 FROM workspace_members m
            WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id}
          ))
            AND d.status <> 'deleted'
          ORDER BY d.created_at DESC
          LIMIT 6
        `,
      );
      const recentDocuments: DashboardRecentDocument[] = (
        recentResult as unknown as { rows: RecentRow[] }
      ).rows.map((row) => ({
        id: row.id,
        workspaceId: row.workspace_id,
        workspaceName: row.workspace_name,
        title: row.title,
        fileType: row.file_type,
        status: row.status,
        createdAt: new Date(row.created_at).toISOString(),
      }));

      const reviewsResult = await db.execute(
        sql`
          SELECT COUNT(*)::int AS reviews_today
          FROM card_reviews r
          JOIN flashcards c ON c.id = r.card_id
          JOIN decks d ON d.id = c.deck_id
          JOIN workspaces w ON w.id = d.workspace_id
          WHERE (w.user_id = ${ctx.user.id} OR EXISTS (
            SELECT 1 FROM workspace_members m
            WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id}
          ))
            AND r.user_id = ${ctx.user.id}
            AND r.reviewed_at >= date_trunc('day', now())
        `,
      );
      const reviewsToday = Number(
        (reviewsResult as unknown as { rows: Array<{ reviews_today: number }> })
          .rows[0]?.reviews_today ?? 0,
      );

      const streak = evaluateStreak(
        await reviewDays(ctx.user.id),
        new Date(),
        (await getSettingBoolean('study.streakGrace')) ? 1 : 0,
      );

      const wordsResult = await db.execute(
        sql`
          SELECT COALESCE(SUM((d.metadata->>'wordCount')::bigint), 0)::bigint AS words
          FROM documents d
          JOIN workspaces w ON w.id = d.workspace_id
          WHERE (w.user_id = ${ctx.user.id} OR EXISTS (
            SELECT 1 FROM workspace_members m
            WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id}
          ))
            AND d.status <> 'deleted'
        `,
      );
      const wordsIngested = Number(
        (wordsResult as unknown as { rows: Array<{ words: string }> }).rows[0]
          ?.words ?? 0,
      );

      return {
        totals: {
          topics: topics.length,
          documents: topics.reduce(
            (sum, topic) => sum + topic.documentCount,
            0,
          ),
          dueCards: topics.reduce((sum, topic) => sum + topic.dueCount, 0),
          weakSpots: topics.reduce((sum, topic) => sum + topic.weakSpots, 0),
          dailyGoal: Math.max(
            1,
            (await getSettingNumber('study.dailyGoal')) || 20,
          ),
          streakDays: streak.days,
          streakGraceUsed: streak.graceUsed,
          reviewsToday,
          wordsIngested,
        },
        topics,
        recentDocuments,
      };
    },
  ),
});

/**
 * Distinct UTC days with at least one card review, across every workspace the
 * caller can review in — the streak is a habit, not a per-topic figure.
 */
async function reviewDays(userId: string): Promise<string[]> {
  const result = await db.execute(
    sql`
      SELECT DISTINCT to_char(r.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
      FROM card_reviews r
      JOIN flashcards c ON c.id = r.card_id
      JOIN decks d ON d.id = c.deck_id
      JOIN workspaces w ON w.id = d.workspace_id
      WHERE r.user_id = ${userId}
        AND r.reviewed_at >= now() - interval '90 days'
        AND (w.user_id = ${userId} OR EXISTS (
          SELECT 1 FROM workspace_members m
          WHERE m.workspace_id = w.id AND m.user_id = ${userId}
        ))
      ORDER BY day DESC
    `,
  );
  return (
    (result as unknown as { rows: Array<{ day: string }> }).rows ?? []
  ).map((row) => row.day);
}
