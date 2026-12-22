import { TRPCError } from '@trpc/server';

import {
  teachbackGapsToCardsInputSchema,
  teachbackGradeInputSchema,
  workspaceIdSchema,
  type TeachbackAttempt,
  type TeachbackGapsToCardsResult,
  type TeachbackHistoryResult,
  type TeachbackSuggestionsResult,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { ApiError } from '../../platform/errors.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import {
  getTeachableSuggestions,
  gradeTeachback,
  listTeachbackAttempts,
  teachbackGapsToCards,
} from './service.js';

async function asTrpc<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof ApiError) {
      throw new TRPCError({
        code:
          err.status === 404
            ? 'NOT_FOUND'
            : err.status === 403
              ? 'FORBIDDEN'
              : err.status === 429
                ? 'TOO_MANY_REQUESTS'
                : err.status === 502 || err.status === 504
                  ? 'BAD_GATEWAY'
                  : err.status === 503
                    ? 'SERVICE_UNAVAILABLE'
                    : 'BAD_REQUEST',
        message: err.message,
      });
    }
    throw err;
  }
}

/**
 * Teach-back (Milestone 2, issue #111). Personal learning evidence: any member
 * who can read the topic may be graded; turning gaps into shared cards needs
 * editor access, checked in the service.
 */
export const teachbackRouter = t.router({
  suggestions: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<TeachbackSuggestionsResult> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'reader');
      return {
        prompts: await getTeachableSuggestions(ctx.user.id, input.workspaceId),
      };
    }),

  grade: protectedProcedure
    .input(teachbackGradeInputSchema)
    .mutation(async ({ ctx, input }): Promise<TeachbackAttempt> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'reader');
      return asTrpc(() =>
        gradeTeachback({
          userId: ctx.user.id,
          workspaceId: input.workspaceId,
          concept: input.concept,
          explanation: input.explanation,
          ...(input.sourceLanes ? { sourceLanes: input.sourceLanes } : {}),
        }),
      );
    }),

  history: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<TeachbackHistoryResult> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'reader');
      return {
        attempts: await listTeachbackAttempts(ctx.user.id, input.workspaceId),
      };
    }),

  gapsToCards: protectedProcedure
    .input(teachbackGapsToCardsInputSchema)
    .mutation(async ({ ctx, input }): Promise<TeachbackGapsToCardsResult> =>
      asTrpc(() => teachbackGapsToCards(ctx.user.id, input)),
    ),
});
