import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import {
  calendarRangeInputSchema,
  type CalendarDayDetail,
  type CalendarMonth,
  type CalendarSummary,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  cardReviews,
  cardStates,
  decks,
  flashcards,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';

/**
 * Study calendar (issue #138): what is due and what was reviewed, per day, in
 * the caller's time zone.
 *
 * Two sources: `card_states.due_at` (the schedule FSRS produced, per member —
 * ADR 0008) and `card_reviews.reviewed_at` (what actually happened). Both are
 * `timestamptz`, so bucketing is a time-zone question, not a formatting one:
 * `due_at AT TIME ZONE 'Europe/Berlin'` yields a local timestamp, and its date
 * is the day the learner would call "today". A fixed UTC offset would be wrong
 * for half the year in half the world.
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Postgres rejects an unknown zone at query time; validate before binding. */
async function safeZone(candidate: string | undefined): Promise<string> {
  if (!candidate || !/^[\w+/.-]+$/.test(candidate)) return 'UTC';
  try {
    const result = await db.execute(
      sql`SELECT 1 FROM pg_timezone_names WHERE name = ${candidate} LIMIT 1`,
    );
    return result.rows.length > 0 ? candidate : 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Last day of the range: `to`, or `from` when the caller asks for one day. */
function rangeBounds(input: { from: string; to?: string }): {
  start: string;
  endExclusive: string;
} {
  const start = DATE_RE.test(input.from) ? input.from : '1970-01-01';
  const end = DATE_RE.test(input.to ?? input.from)
    ? (input.to ?? input.from)
    : start;
  // Inclusive `to` becomes an exclusive upper bound for the SQL filter.
  const endDate = new Date(`${end}T00:00:00Z`);
  endDate.setUTCDate(endDate.getUTCDate() + 1);
  return { start, endExclusive: endDate.toISOString().slice(0, 10) };
}

export const calendarRouter = t.router({
  month: protectedProcedure
    .input(calendarRangeInputSchema)
    .query(async ({ ctx, input }): Promise<CalendarMonth> => {
      const timeZone = await safeZone(input.timeZone);
      const { start, endExclusive } = rangeBounds(input);

      const tz = sql.raw(`'${timeZone}'`);
      const workspaceFilter = input.workspaceId
        ? and(
            workspaceAccessPredicate(ctx.user.id),
            eq(workspaces.id, input.workspaceId),
          )
        : workspaceAccessPredicate(ctx.user.id);

      // Due cards: this member's schedule, bucketed by local date.
      const dueRows = await db
        .select({
          day: sql<string>`to_char((${cardStates.dueAt} AT TIME ZONE ${tz})::date, 'YYYY-MM-DD')`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(cardStates)
        .innerJoin(flashcards, eq(flashcards.id, cardStates.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardStates.userId, ctx.user.id),
            sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date >= ${start}::date`,
            sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date < ${endExclusive}::date`,
            workspaceFilter,
          ),
        )
        .groupBy(sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date`);

      const reviewedRows = await db
        .select({
          day: sql<string>`to_char((${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date, 'YYYY-MM-DD')`,
          count: sql<number>`COUNT(*)::int`,
          durationMs: sql<number>`COALESCE(SUM(${cardReviews.durationMs}), 0)::bigint`,
          again: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} = 1)::int`,
        })
        .from(cardReviews)
        .innerJoin(flashcards, eq(flashcards.id, cardReviews.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardReviews.userId, ctx.user.id),
            sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date >= ${start}::date`,
            sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date < ${endExclusive}::date`,
            workspaceFilter,
          ),
        )
        .groupBy(sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`);

      // Every day in the range, including the empty ones: a calendar with holes
      // cannot be laid out, and "nothing scheduled" is information.
      const byDay = new Map<
        string,
        { due: number; reviewed: number; durationMs: number; again: number }
      >();
      for (
        let cursor = new Date(`${start}T00:00:00Z`);
        cursor < new Date(`${endExclusive}T00:00:00Z`);
        cursor.setUTCDate(cursor.getUTCDate() + 1)
      ) {
        byDay.set(cursor.toISOString().slice(0, 10), {
          due: 0,
          reviewed: 0,
          durationMs: 0,
          again: 0,
        });
      }
      for (const row of dueRows) {
        const day = byDay.get(row.day);
        if (day) day.due = Number(row.count);
      }
      for (const row of reviewedRows) {
        const day = byDay.get(row.day);
        if (day) {
          day.reviewed = Number(row.count);
          day.durationMs = Number(row.durationMs);
          day.again = Number(row.again);
        }
      }

      const days = [...byDay.entries()].map(([date, counts]) => ({
        date,
        ...counts,
      }));
      return {
        days,
        totals: {
          due: days.reduce((sum, day) => sum + day.due, 0),
          reviewed: days.reduce((sum, day) => sum + day.reviewed, 0),
        },
        timeZone,
      };
    }),

  /**
   * The range at a glance: how much was studied, how well it stuck, and which
   * topics it went into. This is the "summary" the calendar shows above the
   * grid — numbers a learner can act on, not another table.
   */
  summary: protectedProcedure
    .input(calendarRangeInputSchema)
    .query(async ({ ctx, input }): Promise<CalendarSummary> => {
      const timeZone = await safeZone(input.timeZone);
      const tz = sql.raw(`'${timeZone}'`);
      const { start, endExclusive } = rangeBounds(input);
      const workspaceFilter = input.workspaceId
        ? and(
            workspaceAccessPredicate(ctx.user.id),
            eq(workspaces.id, input.workspaceId),
          )
        : workspaceAccessPredicate(ctx.user.id);

      const reviewWindow = and(
        eq(cardReviews.userId, ctx.user.id),
        gte(
          sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
          sql`${start}::date`,
        ),
        lt(
          sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
          sql`${endExclusive}::date`,
        ),
        workspaceFilter,
      );

      const [totals] = await db
        .select({
          reviews: sql<number>`COUNT(*)::int`,
          cardsStudied: sql<number>`COUNT(DISTINCT ${cardReviews.cardId})::int`,
          durationMs: sql<number>`COALESCE(SUM(${cardReviews.durationMs}), 0)::bigint`,
          activeDays: sql<number>`COUNT(DISTINCT (${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date)::int`,
          good: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} >= 3)::int`,
        })
        .from(cardReviews)
        .innerJoin(flashcards, eq(flashcards.id, cardReviews.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(reviewWindow);

      const [dueTotals] = await db
        .select({ due: sql<number>`COUNT(*)::int` })
        .from(cardStates)
        .innerJoin(flashcards, eq(flashcards.id, cardStates.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardStates.userId, ctx.user.id),
            gte(
              sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date`,
              sql`${start}::date`,
            ),
            lt(
              sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date`,
              sql`${endExclusive}::date`,
            ),
            workspaceFilter,
          ),
        );

      const perTopic = await db
        .select({
          workspaceId: workspaces.id,
          workspaceName: workspaces.name,
          reviews: sql<number>`COUNT(*)::int`,
          durationMs: sql<number>`COALESCE(SUM(${cardReviews.durationMs}), 0)::bigint`,
        })
        .from(cardReviews)
        .innerJoin(flashcards, eq(flashcards.id, cardReviews.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(reviewWindow)
        .groupBy(workspaces.id, workspaces.name)
        .orderBy(sql`COUNT(*) DESC`)
        .limit(5);

      const reviews = Number(totals?.reviews ?? 0);
      return {
        from: start,
        to: input.to ?? input.from,
        timeZone,
        reviews,
        cardsStudied: Number(totals?.cardsStudied ?? 0),
        durationMs: Number(totals?.durationMs ?? 0),
        activeDays: Number(totals?.activeDays ?? 0),
        retention: reviews === 0 ? null : Number(totals?.good ?? 0) / reviews,
        due: Number(dueTotals?.due ?? 0),
        topics: perTopic.map((row) => ({
          workspaceId: row.workspaceId,
          workspaceName: row.workspaceName,
          reviews: Number(row.reviews),
          durationMs: Number(row.durationMs),
        })),
      };
    }),

  /** Which topics the day's numbers belong to, with a way into each review. */
  day: protectedProcedure
    .input(
      calendarRangeInputSchema.pick({ timeZone: true }).extend({
        date: calendarRangeInputSchema.shape.from,
        workspaceId: calendarRangeInputSchema.shape.workspaceId,
      }),
    )
    .query(async ({ ctx, input }): Promise<CalendarDayDetail> => {
      const timeZone = await safeZone(input.timeZone);
      const tz = sql.raw(`'${timeZone}'`);
      const day = DATE_RE.test(input.date) ? input.date : '1970-01-01';
      const nextDate = new Date(`${day}T00:00:00Z`);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      const next = nextDate.toISOString().slice(0, 10);

      const workspaceFilter = input.workspaceId
        ? and(
            workspaceAccessPredicate(ctx.user.id),
            eq(workspaces.id, input.workspaceId),
          )
        : workspaceAccessPredicate(ctx.user.id);

      const due = await db
        .select({
          workspaceId: workspaces.id,
          workspaceName: workspaces.name,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(cardStates)
        .innerJoin(flashcards, eq(flashcards.id, cardStates.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardStates.userId, ctx.user.id),
            gte(
              sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date`,
              sql`${day}::date`,
            ),
            lt(
              sql`(${cardStates.dueAt} AT TIME ZONE ${tz})::date`,
              sql`${next}::date`,
            ),
            workspaceFilter,
          ),
        )
        .groupBy(workspaces.id, workspaces.name);

      // What was actually studied: counts, time, the rating split and the cards.
      const reviewed = await db
        .select({
          workspaceId: workspaces.id,
          count: sql<number>`COUNT(*)::int`,
          durationMs: sql<number>`COALESCE(SUM(${cardReviews.durationMs}), 0)::bigint`,
          again: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} = 1)::int`,
          hard: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} = 2)::int`,
          good: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} = 3)::int`,
          easy: sql<number>`COUNT(*) FILTER (WHERE ${cardReviews.rating} = 4)::int`,
        })
        .from(cardReviews)
        .innerJoin(flashcards, eq(flashcards.id, cardReviews.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardReviews.userId, ctx.user.id),
            gte(
              sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
              sql`${day}::date`,
            ),
            lt(
              sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
              sql`${next}::date`,
            ),
            workspaceFilter,
          ),
        )
        .groupBy(workspaces.id);

      const cards = await db
        .select({
          workspaceId: workspaces.id,
          cardId: flashcards.id,
          front: flashcards.front,
          rating: cardReviews.rating,
          durationMs: cardReviews.durationMs,
          reviewedAt: cardReviews.reviewedAt,
        })
        .from(cardReviews)
        .innerJoin(flashcards, eq(flashcards.id, cardReviews.cardId))
        .innerJoin(decks, eq(decks.id, flashcards.deckId))
        .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
        .where(
          and(
            eq(cardReviews.userId, ctx.user.id),
            gte(
              sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
              sql`${day}::date`,
            ),
            lt(
              sql`(${cardReviews.reviewedAt} AT TIME ZONE ${tz})::date`,
              sql`${next}::date`,
            ),
            workspaceFilter,
          ),
        )
        .orderBy(desc(cardReviews.reviewedAt))
        .limit(200);

      const cardsByTopic = new Map<string, typeof cards>();
      for (const card of cards) {
        const list = cardsByTopic.get(card.workspaceId) ?? [];
        list.push(card);
        cardsByTopic.set(card.workspaceId, list);
      }

      const reviewedByTopic = new Map(
        reviewed.map((row) => [row.workspaceId, row]),
      );
      const topics = due.map((row) => {
        const stats = reviewedByTopic.get(row.workspaceId);
        return {
          workspaceId: row.workspaceId,
          workspaceName: row.workspaceName,
          due: Number(row.count),
          reviewed: Number(stats?.count ?? 0),
          durationMs: Number(stats?.durationMs ?? 0),
          ratings: {
            again: Number(stats?.again ?? 0),
            hard: Number(stats?.hard ?? 0),
            good: Number(stats?.good ?? 0),
            easy: Number(stats?.easy ?? 0),
          },
          cards: (cardsByTopic.get(row.workspaceId) ?? [])
            .slice(0, 12)
            .map((card) => ({
              cardId: card.cardId,
              front: card.front,
              rating: card.rating,
              durationMs: card.durationMs,
              reviewedAt: card.reviewedAt.toISOString(),
            })),
        };
      });
      // Topics with reviews but nothing due still belong on the day.
      for (const row of reviewed) {
        if (!topics.some((topic) => topic.workspaceId === row.workspaceId)) {
          const [workspace] = await db
            .select({ name: workspaces.name })
            .from(workspaces)
            .where(eq(workspaces.id, row.workspaceId))
            .limit(1);
          topics.push({
            workspaceId: row.workspaceId,
            workspaceName: workspace?.name ?? 'Topic',
            due: 0,
            reviewed: Number(row.count),
            durationMs: Number(row.durationMs),
            ratings: {
              again: Number(row.again),
              hard: Number(row.hard),
              good: Number(row.good),
              easy: Number(row.easy),
            },
            cards: (cardsByTopic.get(row.workspaceId) ?? [])
              .slice(0, 12)
              .map((card) => ({
                cardId: card.cardId,
                front: card.front,
                rating: card.rating,
                durationMs: card.durationMs,
                reviewedAt: card.reviewedAt.toISOString(),
              })),
          });
        }
      }

      return { date: day, timeZone, topics };
    }),
});
