import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';

import {
  evaluationQuestionInputSchema,
  evaluationRunInputSchema,
  type EvaluationQuestion,
  type EvaluationRun,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  evaluationQuestions,
  evaluationRuns,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { readableSourceWorkspaceIds } from '../workspaces/access.service.js';
import { retrieveForChat } from '../retrieval/service.js';
import { getSettingNumber } from '../settings/settings.service.js';
import { scoreQuestion, summarise } from './metrics.js';

/** A golden set is a study aid, not a benchmark suite: keep it reviewable. */
const MAX_QUESTIONS = 100;

function toQuestion(row: {
  id: string;
  workspaceId: string;
  question: string;
  expectedDocumentIds: string[];
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): EvaluationQuestion {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    question: row.question,
    expectedDocumentIds: row.expectedDocumentIds ?? [],
    notes: row.notes,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function toRun(row: {
  id: string;
  workspaceId: string;
  k: number;
  summary: EvaluationRun['summary'];
  details: EvaluationRun['details'];
  createdAt: Date;
}): EvaluationRun {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    k: row.k,
    summary: row.summary,
    details: row.details,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/**
 * Retrieval evaluation.
 *
 * A golden question names the documents a correct answer must cite. Running the
 * set retrieves for each question through the *same* pipeline the chat uses and
 * records Recall@k, MRR and nDCG@k, so a retrieval change is a comparison rather
 * than an opinion. Runs are stored, which is what makes regression visible.
 *
 * Editing is editor-scoped like re-indexing, because a run spends the instance's
 * embedding quota.
 */
export const evaluationRouter = t.router({
  list: protectedProcedure
    .input(z.object({ workspaceId: z.string().uuid() }))
    .query(async ({ ctx, input }): Promise<EvaluationQuestion[]> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.workspaceId,
        'reader',
      );
      const rows = await db
        .select()
        .from(evaluationQuestions)
        .where(eq(evaluationQuestions.workspaceId, input.workspaceId))
        .orderBy(desc(evaluationQuestions.createdAt));
      return rows.map(toQuestion);
    }),

  create: protectedProcedure
    .input(evaluationQuestionInputSchema)
    .mutation(async ({ ctx, input }): Promise<EvaluationQuestion> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.workspaceId,
        'editor',
      );
      const existing = await db
        .select({ id: evaluationQuestions.id })
        .from(evaluationQuestions)
        .where(eq(evaluationQuestions.workspaceId, input.workspaceId));
      if (existing.length >= MAX_QUESTIONS) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `A golden set holds at most ${MAX_QUESTIONS} questions; remove one first.`,
        });
      }
      const [row] = await db
        .insert(evaluationQuestions)
        .values({
          workspaceId: input.workspaceId,
          createdBy: ctx.user!.id,
          question: input.question,
          expectedDocumentIds: input.expectedDocumentIds,
          notes: input.notes ?? null,
        })
        .returning();
      if (!row) throw new Error('Could not save the question');
      return toQuestion(row);
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }))
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.workspaceId,
        'editor',
      );
      const [row] = await db
        .delete(evaluationQuestions)
        .where(
          and(
            eq(evaluationQuestions.id, input.id),
            eq(evaluationQuestions.workspaceId, input.workspaceId),
          ),
        )
        .returning({ id: evaluationQuestions.id });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Question not found',
        });
      }
      return { deleted: true };
    }),

  /** Past runs, newest first — the regression history. */
  runs: protectedProcedure
    .input(z.object({ workspaceId: z.string().uuid() }))
    .query(async ({ ctx, input }): Promise<EvaluationRun[]> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.workspaceId,
        'reader',
      );
      const rows = await db
        .select()
        .from(evaluationRuns)
        .where(eq(evaluationRuns.workspaceId, input.workspaceId))
        .orderBy(desc(evaluationRuns.createdAt))
        .limit(20);
      return rows.map(toRun);
    }),

  run: protectedProcedure
    .input(evaluationRunInputSchema)
    .mutation(async ({ ctx, input }): Promise<EvaluationRun> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.workspaceId,
        'editor',
      );
      const rows = await db
        .select()
        .from(evaluationQuestions)
        .where(eq(evaluationQuestions.workspaceId, input.workspaceId));
      if (rows.length === 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Add at least one golden question before running.',
        });
      }
      const k = input.k ?? (await getSettingNumber('rag.topK'));
      // Same corpus as chat: the topic plus the workspaces whose sources it uses.
      const sourceWorkspaceIds = await readableSourceWorkspaceIds(
        ctx.user!.id,
        input.workspaceId,
      );

      const details: EvaluationRun['details'] = [];
      for (const row of rows) {
        // The real pipeline: same profile, weights and rewrite settings as chat.
        const retrieval = await retrieveForChat({
          workspaceId: input.workspaceId,
          ...(sourceWorkspaceIds.length > 0 ? { sourceWorkspaceIds } : {}),
          query: row.question,
          history: [],
        });
        const retrieved: string[] = [];
        for (const source of retrieval.sources) {
          if (!retrieved.includes(source.documentId)) {
            retrieved.push(source.documentId);
          }
        }
        const score = scoreQuestion(
          row.expectedDocumentIds ?? [],
          retrieved,
          k,
        );
        details.push({
          questionId: row.id,
          question: row.question,
          expected: row.expectedDocumentIds ?? [],
          retrieved,
          hits: score.hits,
          misses: score.misses,
          recall: score.recall,
          reciprocalRank: score.reciprocalRank,
          ndcg: score.ndcg,
        });
      }

      const summary = summarise(
        details.map((detail) => ({
          recall: detail.recall,
          reciprocalRank: detail.reciprocalRank,
          ndcg: detail.ndcg,
          hits: detail.hits,
          misses: detail.misses,
        })),
      );

      const [saved] = await db
        .insert(evaluationRuns)
        .values({
          workspaceId: input.workspaceId,
          k,
          summary,
          details,
        })
        .returning();
      if (!saved) throw new Error('Could not save the run');
      return toRun(saved);
    }),
});
