import { TRPCError } from '@trpc/server';

import type {
  AuditEventDTO,
  CreatedInvitation,
  InvitationDTO,
  WorkspaceMemberDTO,
} from '@nexus/contracts';
import {
  addWorkspaceMemberInputSchema,
  createInvitationInputSchema,
  invitationIdSchema,
  listAuditEventsInputSchema,
  listInvitationsInputSchema,
  removeWorkspaceMemberInputSchema,
  updateWorkspaceMemberInputSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertSharingEnabled } from './feature.js';
import { ApiError } from '../../platform/errors.js';
import {
  addMember,
  listMembers,
  removeMember,
  updateMemberRole,
} from './member.service.js';
import { listAuditEvents } from '../collaboration/audit.service.js';
import {
  createInvitation,
  listInvitations,
  revokeInvitation,
} from '../collaboration/invitation.service.js';

function asTrpcError(err: unknown): never {
  if (err instanceof ApiError) {
    throw new TRPCError({
      code:
        err.status === 404
          ? 'NOT_FOUND'
          : err.status === 403
            ? 'FORBIDDEN'
            : 'BAD_REQUEST',
      message: err.message,
    });
  }
  throw err;
}

/**
 * Workspace members, roles, invitations and the membership audit.
 *
 * Behind `features.sharing`: a single-person workspace should not present an
 * empty members table and an invite box it cannot use.
 */
export const membersRouter = t.router({
  list: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<WorkspaceMemberDTO[]> => {
      await assertSharingEnabled();
      return listMembers(ctx.user.id, input.workspaceId).catch(asTrpcError);
    }),

  add: protectedProcedure
    .input(addWorkspaceMemberInputSchema)
    .mutation(async ({ ctx, input }): Promise<WorkspaceMemberDTO> => {
      await assertSharingEnabled();
      return addMember(ctx.user.id, input).catch(asTrpcError);
    }),

  updateRole: protectedProcedure
    .input(updateWorkspaceMemberInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ updated: boolean }> => {
      await assertSharingEnabled();
      return updateMemberRole(
        ctx.user.id,
        input.workspaceId,
        input.userId,
        input.role,
      ).catch(asTrpcError);
    }),

  remove: protectedProcedure
    .input(removeWorkspaceMemberInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ removed: boolean }> => {
      await assertSharingEnabled();
      return removeMember(ctx.user.id, input.workspaceId, input.userId).catch(
        asTrpcError,
      );
    }),

  /**
   * Owner-only audit history (issue #102). Not gated: an audit log is a record,
   * not a collaboration feature, and automations write to it with collaboration
   * off.
   */
  audit: protectedProcedure
    .input(listAuditEventsInputSchema)
    .query(async ({ ctx, input }): Promise<AuditEventDTO[]> =>
      listAuditEvents(ctx.user.id, input.workspaceId, input.limit).catch(
        asTrpcError,
      ),
    ),

  /** Invite an address that has no account yet (issue #103). */
  invite: protectedProcedure
    .input(createInvitationInputSchema)
    .mutation(async ({ ctx, input }): Promise<CreatedInvitation> => {
      await assertSharingEnabled();
      return createInvitation(ctx.user.id, input).catch(asTrpcError);
    }),

  invitations: protectedProcedure
    .input(listInvitationsInputSchema)
    .query(async ({ ctx, input }): Promise<InvitationDTO[]> => {
      await assertSharingEnabled();
      return listInvitations(
        ctx.user.id,
        input.workspaceId,
        input.includeResolved,
      ).catch(asTrpcError);
    }),

  revokeInvitation: protectedProcedure
    .input(invitationIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ revoked: boolean }> => {
      await assertSharingEnabled();
      return revokeInvitation(ctx.user.id, input.invitationId).catch(
        asTrpcError,
      );
    }),
});
