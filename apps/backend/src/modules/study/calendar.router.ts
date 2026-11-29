import { and, eq, gte, lt, sql } from 'drizzle-orm';
import {
  calendarRangeInputSchema,
  type CalendarDayDetail,
  type CalendarMonth,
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
      const byDay = new Map<string, { due: number; reviewed: number }>();
      for (
        let cursor = new Date(`${start}T00:00:00Z`);
        cursor < new Date(`${endExclusive}T00:00:00Z`);
        cursor.setUTCDate(cursor.getUTCDate() + 1)
      ) {
        byDay.set(cursor.toISOString().slice(0, 10), { due: 0, reviewed: 0 });
      }
      for (const row of dueRows) {
        const day = byDay.get(row.day);
        if (day) day.due = Number(row.count);
      }
      for (const row of reviewedRows) {
        const day = byDay.get(row.day);
        if (day) day.reviewed = Number(row.count);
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

      const reviewed = await db
        .select({
          workspaceId: workspaces.id,
          count: sql<number>`COUNT(*)::int`,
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

      const reviewedByTopic = new Map(
        reviewed.map((row) => [row.workspaceId, Number(row.count)]),
      );
      const topics = due.map((row) => ({
        workspaceId: row.workspaceId,
        workspaceName: row.workspaceName,
        due: Number(row.count),
        reviewed: reviewedByTopic.get(row.workspaceId) ?? 0,
      }));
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
          });
        }
      }

      return { date: day, timeZone, topics };
    }),
});
