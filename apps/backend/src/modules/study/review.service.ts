import { and, asc, eq, getTableColumns, sql } from 'drizzle-orm';

import type { DueCard, FlashcardDTO, ReviewRating } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import {
  cardReviews,
  cardStates,
  decks,
  flashcards,
  progressEvents,
  workspaces,
} from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { recordEvidenceBestEffort } from '../learner/evidence.service.js';
import {
  emptySchedule,
  previewIntervals,
  scheduleReview,
  type FlashcardSchedule,
} from './fsrs.service.js';

const RATING_VALUE: Record<ReviewRating, number> = {
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
};

type CardRow = typeof flashcards.$inferSelect;
type CardStateRow = typeof cardStates.$inferSelect;

/**
 * Scheduling shown to the caller: their own `card_states` row, or the default
 * "new card, due now" schedule when they have never touched the card. Missing
 * rows are never materialised on read, so browsing a shared deck does not write
 * a thousand rows per member.
 */
function scheduleFromState(
  state: CardStateRow | null | undefined,
): FlashcardSchedule {
  if (!state) return emptySchedule();
  return {
    dueAt: state.dueAt,
    stability: state.stability,
    difficulty: state.difficulty,
    elapsedDays: state.elapsedDays,
    scheduledDays: state.scheduledDays,
    learningSteps: state.learningSteps,
    reps: state.reps,
    lapses: state.lapses,
    state: state.state,
    lastReviewAt: state.lastReviewAt,
  };
}

export function toCardDTO(
  row: CardRow,
  state?: CardStateRow | null,
): FlashcardDTO {
  const schedule = scheduleFromState(state);
  return {
    id: row.id,
    deckId: row.deckId,
    kind: row.kind === 'cloze' ? 'cloze' : 'qa',
    front: row.front,
    back: row.back,
    dueAt: new Date(schedule.dueAt).toISOString(),
    state: schedule.state,
    reps: schedule.reps,
    lapses: schedule.lapses,
    suspended: row.suspended,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/**
 * Due cards for one member with the four FSRS interval previews. Shared by the
 * study UI and `GET /api/v1/reviews/due`; the caller's own state decides what
 * is due, so two members in one topic never wait on each other.
 */
export async function listDueCards(params: {
  userId: string;
  workspaceId: string;
  deckId?: string;
  limit: number;
}): Promise<DueCard[]> {
  const [workspace] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(
      and(
        eq(workspaces.id, params.workspaceId),
        workspaceAccessPredicate(params.userId),
      ),
    )
    .limit(1);
  if (!workspace) throw new ApiError('Workspace not found', 404);

  // A card with no state row for this member is due immediately (`state = 0`,
  // `due_at` defaults to now()), which is exactly what the old schedule did
  // for newly generated cards.
  const dueAt = sql`COALESCE(${cardStates.dueAt}, now())`;
  // `IS NULL` is spelled out rather than folded into COALESCE: a card with no
  // state row is due now, and comparing `now()` against a client timestamp
  // would make a freshly created card invisible for a moment.
  const conditions = [
    eq(decks.workspaceId, params.workspaceId),
    eq(flashcards.suspended, false),
    sql`(${cardStates.dueAt} IS NULL OR ${cardStates.dueAt} <= now())`,
  ];
  if (params.deckId) conditions.push(eq(flashcards.deckId, params.deckId));

  const rows = await db
    .select({
      ...getTableColumns(flashcards),
      deckName: decks.name,
      // A LEFT JOIN without a match yields a row of nulls; the CASE keeps
      // "no state row" distinguishable from "a row with empty defaults".
      state_: sql<unknown>`CASE WHEN ${cardStates.userId} IS NULL THEN NULL
        ELSE to_jsonb(card_states.*) END`,
    })
    .from(flashcards)
    .innerJoin(decks, eq(decks.id, flashcards.deckId))
    .leftJoin(
      cardStates,
      and(
        eq(cardStates.cardId, flashcards.id),
        eq(cardStates.userId, params.userId),
      ),
    )
    .where(and(...conditions))
    .orderBy(asc(dueAt), asc(flashcards.createdAt))
    .limit(params.limit);

  return rows.map((row) => {
    const state = normaliseState(row.state_);
    return {
      ...toCardDTO(row, state),
      deckName: row.deckName,
      intervals: previewIntervals(scheduleFromState(state)),
    };
  });
}

/** `to_jsonb` returns snake_case keys; map them onto the row shape. */
export function normaliseState(value: unknown): CardStateRow | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.user_id == null || raw.card_id == null) return null;
  const toDate = (input: unknown): Date | null =>
    input == null ? null : new Date(String(input));
  return {
    userId: String(raw.user_id),
    cardId: String(raw.card_id),
    dueAt: toDate(raw.due_at) ?? new Date(),
    stability: Number(raw.stability ?? 0),
    difficulty: Number(raw.difficulty ?? 0),
    elapsedDays: Number(raw.elapsed_days ?? 0),
    scheduledDays: Number(raw.scheduled_days ?? 0),
    learningSteps: Number(raw.learning_steps ?? 0),
    reps: Number(raw.reps ?? 0),
    lapses: Number(raw.lapses ?? 0),
    state: Number(raw.state ?? 0),
    lastReviewAt: toDate(raw.last_review_at),
    updatedAt: toDate(raw.updated_at) ?? new Date(),
  };
}

/**
 * Submit one rating for the caller: reschedule their own state with FSRS,
 * record the review (attributed to them) and a progress event, then report how
 * many cards are still due *for them*.
 */
export async function submitCardReview(params: {
  userId: string;
  cardId: string;
  rating: ReviewRating;
  durationMs?: number;
}): Promise<{ nextDueAt: string; remaining: number }> {
  const [row] = await db
    .select({
      ...getTableColumns(flashcards),
      workspaceId: decks.workspaceId,
    })
    .from(flashcards)
    .innerJoin(decks, eq(decks.id, flashcards.deckId))
    .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
    .where(
      and(
        eq(flashcards.id, params.cardId),
        workspaceAccessPredicate(params.userId),
      ),
    )
    .limit(1);
  if (!row) throw new ApiError('Card not found', 404);

  const [existing] = await db
    .select()
    .from(cardStates)
    .where(
      and(eq(cardStates.userId, params.userId), eq(cardStates.cardId, row.id)),
    )
    .limit(1);

  const next = scheduleReview(
    scheduleFromState(existing),
    params.rating,
    new Date(),
  );
  const stateValues = {
    dueAt: next.dueAt,
    stability: next.stability,
    difficulty: next.difficulty,
    elapsedDays: next.elapsedDays,
    scheduledDays: next.scheduledDays,
    learningSteps: next.learningSteps,
    reps: next.reps,
    lapses: next.lapses,
    state: next.state,
    lastReviewAt: next.lastReviewAt,
    updatedAt: new Date(),
  };
  await db
    .insert(cardStates)
    .values({ userId: params.userId, cardId: row.id, ...stateValues })
    .onConflictDoUpdate({
      target: [cardStates.userId, cardStates.cardId],
      set: stateValues,
    });

  const [review] = await db
    .insert(cardReviews)
    .values({
      cardId: row.id,
      userId: params.userId,
      rating: RATING_VALUE[params.rating],
      durationMs: params.durationMs ?? null,
    })
    .returning({ id: cardReviews.id });
  await db.insert(progressEvents).values({
    userId: params.userId,
    workspaceId: row.workspaceId,
    kind: 'review',
    subject: row.deckId,
    correct: params.rating !== 'again',
    durationMs: params.durationMs ?? null,
  });
  await recordEvidenceBestEffort({
    userId: params.userId,
    workspaceId: row.workspaceId,
    kind: 'card_review',
    sourceId: review?.id ?? null,
    outcome: params.rating,
    detail: {
      cardId: row.id,
      deckId: row.deckId,
      durationMs: params.durationMs ?? null,
    },
  });

  const remainingResult = await db.execute(
    sql`
      SELECT COUNT(*)::int AS remaining
      FROM flashcards c
      JOIN decks d ON d.id = c.deck_id
      LEFT JOIN card_states s
        ON s.card_id = c.id AND s.user_id = ${params.userId}
      WHERE d.workspace_id = ${row.workspaceId}
        AND NOT c.suspended
        AND COALESCE(s.due_at, now()) <= now()
    `,
  );
  const remaining = (
    remainingResult as unknown as { rows: Array<{ remaining: number }> }
  ).rows[0];

  return {
    nextDueAt: next.dueAt.toISOString(),
    remaining: Number(remaining?.remaining ?? 0),
  };
}
