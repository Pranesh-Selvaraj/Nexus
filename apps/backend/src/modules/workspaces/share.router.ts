import type { CreatedShareLink, ShareLinkDTO } from '@nexus/contracts';
import {
  createShareLinkInputSchema,
  shareLinkIdSchema,
  workspaceIdSchema,
} from '@nexus/contracts';
import { TRPCError } from '@trpc/server';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { ApiError } from '../../platform/errors.js';
import { assertSharingEnabled } from './feature.js';
import {
  createShareLink,
  listShareLinks,
  revokeShareLink,
} from './share.service.js';

function asTrpcError(err: unknown): never {
  if (err instanceof ApiError) {
    throw new TRPCError({
      code: err.status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
      message: err.message,
    });
  }
  throw err;
}

/**
 * Read-only share links (L-13). Session-only management: an API key cannot
 * mint a capability URL for a workspace.
 *
 * Behind `features.sharing`: a public capability URL is the most outward-facing
 * thing Nexus can create, so it is never available without an explicit opt-in.
 */
export const shareRouter = t.router({
  list: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<ShareLinkDTO[]> => {
      await assertSharingEnabled();
      return listShareLinks(ctx.user.id, input.workspaceId).catch(asTrpcError);
    }),

  create: protectedProcedure
    .input(createShareLinkInputSchema)
    .mutation(async ({ ctx, input }): Promise<CreatedShareLink> => {
      await assertSharingEnabled();
      return createShareLink(ctx.user.id, input).catch(asTrpcError);
    }),

  revoke: protectedProcedure
    .input(shareLinkIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ revoked: boolean }> => {
      await assertSharingEnabled();
      return revokeShareLink(ctx.user.id, input.id).catch(asTrpcError);
    }),
});
