import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm';

import type {
  DeckDTO,
  DueCard,
  FlashcardDTO,
  StudyProgress,
} from '@nexus/contracts';
import {
  cardIdSchema,
  createCardInputSchema,
  createDeckInputSchema,
  deckIdSchema,
  dueCardsInputSchema,
  generateCardsInputSchema,
  reviewCardInputSchema,
  updateCardInputSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import { ApiError } from '../../platform/errors.js';
import {
  cardStates,
  decks,
  flashcards,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { getOrCreateDefaultDeck } from './deck.service.js';
import { evaluateStreak } from './fsrs.service.js';
import {
  getSettingBoolean,
  getSettingNumber,
} from '../settings/settings.service.js';
import { loadDocumentText } from '../documents/source-text.service.js';
import {
  listDueCards,
  normaliseState,
  submitCardReview,
  toCardDTO,
} from './review.service.js';
import { generateCardsFromText } from './study.service.js';
import { consumeModelBudgetTrpc } from '../usage/budget.service.js';

async function assertWorkspaceOwnership(
  userId: string,
  workspaceId: string,
  minRole: 'reader' | 'editor' | 'owner' = 'reader',
): Promise<void> {
  await assertWorkspaceAccessTrpc(userId, workspaceId, minRole);
}

export const studyRouter = t.router({
  /** Dashboard numbers for a workspace. */
  progress: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<StudyProgress> => {
      await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
      const userId = ctx.user.id;

      const cardResult = await db.execute(
        sql`
          SELECT
            COUNT(*)::int AS total_cards,
            COUNT(*) FILTER (
              WHERE NOT c.suspended AND COALESCE(s.due_at, now()) <= now()
            )::int AS due_now,
            COUNT(*) FILTER (
              WHERE NOT c.suspended AND COALESCE(s.state, 0) = 0
            )::int AS new_cards,
            COUNT(*) FILTER (WHERE c.created_at >= now() - interval '7 days')::int AS cards_added_7d
          FROM flashcards c
          JOIN decks d ON d.id = c.deck_id
          LEFT JOIN card_states s
            ON s.card_id = c.id AND s.user_id = ${userId}
          WHERE d.workspace_id = ${input.workspaceId}
        `,
      );
      const cardRow = (
        cardResult as unknown as {
          rows: Array<{
            total_cards: number;
            due_now: number;
            new_cards: number;
            cards_added_7d: number;
          }>;
        }
      ).rows[0];

      const reviewResult = await db.execute(
        sql`
          SELECT
            COUNT(*) FILTER (WHERE r.reviewed_at >= date_trunc('day', now()))::int AS reviews_today,
            AVG(CASE WHEN r.rating >= 3 THEN 1.0 ELSE 0.0 END)
              FILTER (WHERE r.reviewed_at >= now() - interval '30 days') AS retention
          FROM card_reviews r
          JOIN flashcards c ON c.id = r.card_id
          JOIN decks d ON d.id = c.deck_id
          WHERE d.workspace_id = ${input.workspaceId}
            AND r.user_id = ${userId}
        `,
      );
      const reviewRow = (
        reviewResult as unknown as {
          rows: Array<{
            reviews_today: number;
            retention: string | number | null;
          }>;
        }
      ).rows[0];

      const daysResult = await db.execute(
        sql`
          SELECT DISTINCT
            to_char(r.reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
          FROM card_reviews r
          JOIN flashcards c ON c.id = r.card_id
          JOIN decks d ON d.id = c.deck_id
          WHERE d.workspace_id = ${input.workspaceId}
            AND r.user_id = ${userId}
            AND r.reviewed_at >= now() - interval '90 days'
          ORDER BY day DESC
        `,
      );
      const days = (
        daysResult as unknown as { rows: Array<{ day: string }> }
      ).rows.map((row) => row.day);

      const historyResult = await db.execute(
        sql`
          WITH days AS (
            SELECT generate_series(
              (now() AT TIME ZONE 'UTC')::date - 13,
              (now() AT TIME ZONE 'UTC')::date,
              interval '1 day'
            )::date AS day
          ),
          rev AS (
            SELECT
              (r.reviewed_at AT TIME ZONE 'UTC')::date AS day,
              COUNT(*)::int AS reviews,
              COUNT(*) FILTER (WHERE r.rating >= 3)::int AS recalled
            FROM card_reviews r
            JOIN flashcards c ON c.id = r.card_id
            JOIN decks dk ON dk.id = c.deck_id
            WHERE dk.workspace_id = ${input.workspaceId}
              AND r.user_id = ${userId}
              AND r.reviewed_at >= now() - interval '14 days'
            GROUP BY 1
          )
          SELECT
            to_char(days.day, 'YYYY-MM-DD') AS date,
            COALESCE(rev.reviews, 0)::int AS reviews,
            COALESCE(rev.recalled, 0)::int AS recalled
          FROM days
          LEFT JOIN rev ON rev.day = days.day
          ORDER BY days.day
        `,
      );
      const history = (
        historyResult as unknown as {
          rows: Array<{ date: string; reviews: number; recalled: number }>;
        }
      ).rows.map((row) => ({
        date: row.date,
        reviews: Number(row.reviews),
        recalled: Number(row.recalled),
      }));

      const retention =
        reviewRow?.retention == null ? null : Number(reviewRow.retention);
      const dailyGoal = Math.max(
        1,
        (await getSettingNumber('study.dailyGoal')) || 20,
      );
      const reviewsToday = Number(reviewRow?.reviews_today ?? 0);
      const grace = await getSettingBoolean('study.streakGrace');
      const streak = evaluateStreak(days, new Date(), grace ? 1 : 0);
      const streakDays = streak.days;

      return {
        totalCards: Number(cardRow?.total_cards ?? 0),
        dueNow: Number(cardRow?.due_now ?? 0),
        newCards: Number(cardRow?.new_cards ?? 0),
        reviewsToday,
        streakDays,
        retention30d:
          retention == null || Number.isNaN(retention)
            ? null
            : Math.min(1, Math.max(0, retention)),
        cardsAdded7d: Number(cardRow?.cards_added_7d ?? 0),
        dailyGoal,
        goalMet: reviewsToday >= dailyGoal,
        // A streak from yesterday is alive but unprotected until today is done.
        streakAtRisk: streakDays > 0 && reviewsToday === 0,
        streakGraceUsed: streak.graceUsed,
        history,
      };
    }),

  decks: t.router({
    list: protectedProcedure
      .input(workspaceIdSchema)
      .query(async ({ ctx, input }): Promise<DeckDTO[]> => {
        await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
        const result = await db.execute(
          sql`
            SELECT d.id, d.workspace_id, d.name, d.created_at,
              COUNT(c.id)::int AS card_count,
              COUNT(c.id) FILTER (
                WHERE NOT c.suspended AND COALESCE(s.due_at, now()) <= now()
              )::int AS due_count,
              COUNT(c.id) FILTER (
                WHERE NOT c.suspended AND COALESCE(s.state, 0) = 0
              )::int AS new_count,
              (
                SELECT AVG(CASE WHEN r.rating >= 3 THEN 1.0 ELSE 0.0 END)
                FROM card_reviews r
                JOIN flashcards rc ON rc.id = r.card_id
                WHERE rc.deck_id = d.id
                  AND r.user_id = ${ctx.user.id}
                  AND r.reviewed_at >= now() - interval '30 days'
              ) AS retention,
              (
                SELECT MAX(r.reviewed_at)
                FROM card_reviews r
                JOIN flashcards rc ON rc.id = r.card_id
                WHERE rc.deck_id = d.id AND r.user_id = ${ctx.user.id}
              ) AS last_reviewed
            FROM decks d
            LEFT JOIN flashcards c ON c.deck_id = d.id
            LEFT JOIN card_states s
              ON s.card_id = c.id AND s.user_id = ${ctx.user.id}
            WHERE d.workspace_id = ${input.workspaceId}
            GROUP BY d.id
            ORDER BY d.created_at ASC
          `,
        );
        const rows = (
          result as unknown as {
            rows: Array<{
              id: string;
              workspace_id: string;
              name: string;
              created_at: Date;
              card_count: number;
              due_count: number;
              new_count: number;
              retention: string | number | null;
              last_reviewed: Date | null;
            }>;
          }
        ).rows;
        return rows.map((row) => {
          const retention =
            row.retention == null ? null : Number(row.retention);
          return {
            id: row.id,
            workspaceId: row.workspace_id,
            name: row.name,
            cardCount: Number(row.card_count),
            dueCount: Number(row.due_count),
            newCount: Number(row.new_count),
            retention30d:
              retention == null || Number.isNaN(retention)
                ? null
                : Math.min(1, Math.max(0, retention)),
            lastReviewedAt: row.last_reviewed
              ? new Date(row.last_reviewed).toISOString()
              : null,
            createdAt: new Date(row.created_at).toISOString(),
          };
        });
      }),

    create: protectedProcedure
      .input(createDeckInputSchema)
      .mutation(async ({ ctx, input }): Promise<DeckDTO> => {
        await assertWorkspaceOwnership(
          ctx.user.id,
          input.workspaceId,
          'editor',
        );
        const [created] = await db
          .insert(decks)
          .values({ workspaceId: input.workspaceId, name: input.name })
          .returning();
        if (!created) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        return {
          id: created.id,
          workspaceId: created.workspaceId,
          name: created.name,
          cardCount: 0,
          dueCount: 0,
          newCount: 0,
          retention30d: null,
          lastReviewedAt: null,
          createdAt: new Date(created.createdAt).toISOString(),
        };
      }),

    rename: protectedProcedure
      .input(deckIdSchema.extend({ name: createDeckInputSchema.shape.name }))
      .mutation(async ({ ctx, input }): Promise<{ renamed: boolean }> => {
        const [deck] = await db
          .select({ id: decks.id, workspaceId: decks.workspaceId })
          .from(decks)
          .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
          .where(
            and(
              eq(decks.id, input.deckId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!deck) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Deck not found' });
        }
        await assertWorkspaceOwnership(ctx.user.id, deck.workspaceId, 'editor');
        await db
          .update(decks)
          .set({ name: input.name })
          .where(eq(decks.id, deck.id));
        return { renamed: true };
      }),

    delete: protectedProcedure
      .input(deckIdSchema)
      .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
        const [deck] = await db
          .select({ id: decks.id, workspaceId: decks.workspaceId })
          .from(decks)
          .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
          .where(
            and(
              eq(decks.id, input.deckId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!deck) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Deck not found' });
        }
        await assertWorkspaceOwnership(ctx.user.id, deck.workspaceId, 'editor');
        await db.delete(decks).where(eq(decks.id, deck.id));
        return { deleted: true };
      }),
  }),

  cards: t.router({
    /** Due cards (workspace-wide or one deck) with rating interval previews. */
    due: protectedProcedure
      .input(dueCardsInputSchema)
      .query(async ({ ctx, input }): Promise<DueCard[]> => {
        return listDueCards({
          userId: ctx.user.id,
          workspaceId: input.workspaceId,
          deckId: input.deckId,
          limit: input.limit,
        }).catch((err: unknown) => {
          if (err instanceof ApiError) {
            throw new TRPCError({
              code: err.status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
              message: err.message,
            });
          }
          throw err;
        });
      }),

    /**
     * Every card in one deck, for browsing and editing.
     *
     * Unlike `due`, this includes suspended cards and cards scheduled for
     * later: the deck browser is where you fix a bad card or put one aside, so
     * hiding the ones not due now would hide the ones most worth editing.
     */
    list: protectedProcedure
      .input(deckIdSchema)
      .query(async ({ ctx, input }): Promise<FlashcardDTO[]> => {
        const [deck] = await db
          .select({ id: decks.id })
          .from(decks)
          .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
          .where(
            and(
              eq(decks.id, input.deckId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!deck) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Deck not found' });
        }
        const rows = await db
          .select({
            ...getTableColumns(flashcards),
            state_: sql<unknown>`CASE WHEN ${cardStates.userId} IS NULL THEN NULL
              ELSE to_jsonb(card_states.*) END`,
          })
          .from(flashcards)
          .leftJoin(
            cardStates,
            and(
              eq(cardStates.cardId, flashcards.id),
              eq(cardStates.userId, ctx.user.id),
            ),
          )
          .where(eq(flashcards.deckId, input.deckId))
          .orderBy(asc(flashcards.createdAt));
        return rows.map((row) => toCardDTO(row, normaliseState(row.state_)));
      }),

    /** Submit one review rating and schedule the next occurrence. */
    review: protectedProcedure
      .input(reviewCardInputSchema)
      .mutation(
        async ({
          ctx,
          input,
        }): Promise<{ nextDueAt: string; remaining: number }> => {
          return submitCardReview({
            userId: ctx.user.id,
            cardId: input.cardId,
            rating: input.rating,
            durationMs: input.durationMs,
          }).catch((err: unknown) => {
            if (err instanceof ApiError) {
              throw new TRPCError({
                code: err.status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
                message: err.message,
              });
            }
            throw err;
          });
        },
      ),

    create: protectedProcedure
      .input(createCardInputSchema)
      .mutation(async ({ ctx, input }): Promise<FlashcardDTO> => {
        const [deck] = await db
          .select({ id: decks.id })
          .from(decks)
          .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
          .where(
            and(
              eq(decks.id, input.deckId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!deck) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Deck not found' });
        }
        // New cards have no scheduling row yet; the first review creates the
        // caller's `card_states` entry (ADR 0008).
        const [created] = await db
          .insert(flashcards)
          .values({
            deckId: deck.id,
            kind: input.kind ?? 'qa',
            front: input.front,
            back: input.back,
            sourceChunkId: input.sourceChunkId ?? null,
            sourceMessageId: input.sourceMessageId ?? null,
          })
          .returning();
        if (!created) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        return toCardDTO(created, null);
      }),

    update: protectedProcedure
      .input(updateCardInputSchema)
      .mutation(async ({ ctx, input }): Promise<FlashcardDTO> => {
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
              eq(flashcards.id, input.cardId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Card not found' });
        }
        await assertWorkspaceOwnership(ctx.user.id, row.workspaceId, 'editor');
        const [updated] = await db
          .update(flashcards)
          .set({
            front: input.front ?? row.front,
            back: input.back ?? row.back,
            suspended: input.suspended ?? row.suspended,
          })
          .where(eq(flashcards.id, row.id))
          .returning();
        if (!updated) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        // The response carries the caller's own schedule, not a co-member's.
        const [viewerState] = await db
          .select()
          .from(cardStates)
          .where(
            and(
              eq(cardStates.userId, ctx.user.id),
              eq(cardStates.cardId, updated.id),
            ),
          )
          .limit(1);
        return toCardDTO(updated, viewerState ?? null);
      }),

    delete: protectedProcedure
      .input(cardIdSchema)
      .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
        const [row] = await db
          .select({ id: flashcards.id, workspaceId: decks.workspaceId })
          .from(flashcards)
          .innerJoin(decks, eq(decks.id, flashcards.deckId))
          .innerJoin(workspaces, eq(workspaces.id, decks.workspaceId))
          .where(
            and(
              eq(flashcards.id, input.cardId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Card not found' });
        }
        await assertWorkspaceOwnership(ctx.user.id, row.workspaceId, 'editor');
        await db.delete(flashcards).where(eq(flashcards.id, row.id));
        return { deleted: true };
      }),

    /** Generate cards from a document or a text selection. */
    generate: protectedProcedure
      .input(generateCardsInputSchema)
      .mutation(
        async ({
          ctx,
          input,
        }): Promise<{ deckId: string; created: FlashcardDTO[] }> => {
          await assertWorkspaceOwnership(
            ctx.user.id,
            input.workspaceId,
            'editor',
          );

          const sourceText = input.documentId
            ? await loadDocumentText(input.workspaceId, input.documentId)
            : (input.text ?? '');
          await consumeModelBudgetTrpc(ctx.user.id, 1);

          const generated = await generateCardsFromText(
            sourceText,
            input.count,
          );
          if (generated.length === 0) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message:
                'Could not generate flashcards from this material. Try a longer passage or a different model.',
            });
          }

          let deckId = input.deckId ?? null;
          if (deckId) {
            const [deck] = await db
              .select({ id: decks.id })
              .from(decks)
              .where(
                and(
                  eq(decks.id, deckId),
                  eq(decks.workspaceId, input.workspaceId),
                ),
              )
              .limit(1);
            if (!deck) {
              throw new TRPCError({
                code: 'NOT_FOUND',
                message: 'Deck not found',
              });
            }
          } else {
            deckId = await getOrCreateDefaultDeck(input.workspaceId);
          }

          const created: FlashcardDTO[] = [];
          for (const card of generated) {
            const [row] = await db
              .insert(flashcards)
              .values({
                deckId,
                kind: 'qa',
                front: card.front,
                back: card.back,
              })
              .returning();
            if (row) created.push(toCardDTO(row, null));
          }

          return { deckId, created };
        },
      ),

    /** CSV export of a deck (or the whole workspace) for Anki import. */
    exportCsv: protectedProcedure
      .input(
        workspaceIdSchema.extend({
          deckId: deckIdSchema.shape.deckId.optional(),
        }),
      )
      .query(
        async ({ ctx, input }): Promise<{ filename: string; csv: string }> => {
          await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
          const conditions = [eq(decks.workspaceId, input.workspaceId)];
          if (input.deckId)
            conditions.push(eq(flashcards.deckId, input.deckId));
          const rows = await db
            .select({ front: flashcards.front, back: flashcards.back })
            .from(flashcards)
            .innerJoin(decks, eq(decks.id, flashcards.deckId))
            .where(and(...conditions))
            .orderBy(desc(flashcards.createdAt))
            .limit(5000);

          const escape = (value: string): string =>
            `"${value.replace(/"/g, '""')}"`;
          const csv = [
            'front,back',
            ...rows.map((row) => `${escape(row.front)},${escape(row.back)}`),
          ].join('\n');

          return { filename: 'nexus-flashcards.csv', csv };
        },
      ),
  }),
});
