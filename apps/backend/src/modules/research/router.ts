import { TRPCError } from '@trpc/server';

import {
  approveResearchInputSchema,
  dismissResearchInputSchema,
  proposeResearchInputSchema,
  researchListInputSchema,
  type ResearchProposal,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { ApiError } from '../../platform/errors.js';
import {
  approveResearch,
  dismissResearch,
  listResearch,
  proposeResearch,
} from './service.js';

/** Convert the service layer's ApiError into the right tRPC code. */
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
                : err.status === 503
                  ? 'SERVICE_UNAVAILABLE'
                  : err.status === 502 || err.status === 504
                    ? 'BAD_GATEWAY'
                    : 'BAD_REQUEST',
        message: err.message,
      });
    }
    throw err;
  }
}

/**
 * Source scout and approval gate (phase 15b). Proposals are scoped to a
 * workspace the caller can edit; reading proposals needs only reader access.
 * Approving is the only path that ingests a web source, and it labels the
 * resulting document `researched`.
 */
export const researchRouter = t.router({
  list: protectedProcedure
    .input(researchListInputSchema)
    .query(async ({ ctx, input }): Promise<ResearchProposal[]> =>
      asTrpc(() => listResearch(ctx.user.id, input.workspaceId)),
    ),

  propose: protectedProcedure
    .input(proposeResearchInputSchema)
    .mutation(async ({ ctx, input }): Promise<ResearchProposal> =>
      asTrpc(() =>
        proposeResearch({
          userId: ctx.user.id,
          workspaceId: input.workspaceId,
          goal: input.goal,
          ...(input.level ? { level: input.level } : {}),
          ...(input.timeframe ? { timeframe: input.timeframe } : {}),
        }),
      ),
    ),

  approve: protectedProcedure
    .input(approveResearchInputSchema)
    .mutation(async ({ ctx, input }): Promise<ResearchProposal> =>
      asTrpc(() =>
        approveResearch({
          userId: ctx.user.id,
          proposalId: input.proposalId,
          urls: input.urls,
        }),
      ),
    ),

  dismiss: protectedProcedure
    .input(dismissResearchInputSchema)
    .mutation(async ({ ctx, input }): Promise<ResearchProposal> =>
      asTrpc(() =>
        dismissResearch({ userId: ctx.user.id, proposalId: input.proposalId }),
      ),
    ),
});
