import { z } from 'zod';

/**
 * Collaboration contracts shared by the API and the UI: comments on notes and
 * highlights, the workspace audit log, and email invitations (Phase 11a).
 */

export const commentTargetKindSchema = z.enum(['note', 'highlight']);
export type CommentTargetKind = z.infer<typeof commentTargetKindSchema>;

export const commentDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  targetKind: commentTargetKindSchema,
  targetId: z.string().uuid(),
  authorId: z.string().uuid(),
  authorName: z.string().nullable(),
  authorEmail: z.string(),
  /** True when the caller wrote the comment (drives edit/delete affordances). */
  mine: z.boolean(),
  /** True when the caller may delete it: the author or the workspace owner. */
  canDelete: z.boolean(),
  bodyMd: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CommentDTO = z.infer<typeof commentDTOSchema>;

export const commentCountsSchema = z.record(
  z.string().uuid(),
  z.number().int().nonnegative(),
);
export type CommentCounts = z.infer<typeof commentCountsSchema>;

export const listCommentsInputSchema = z.object({
  workspaceId: z.string().uuid(),
  targetKind: commentTargetKindSchema,
  targetId: z.string().uuid(),
});

export const createCommentInputSchema = z.object({
  workspaceId: z.string().uuid(),
  targetKind: commentTargetKindSchema,
  targetId: z.string().uuid(),
  bodyMd: z.string().trim().min(1).max(4000),
});
export type CreateCommentInput = z.infer<typeof createCommentInputSchema>;

export const updateCommentInputSchema = z.object({
  commentId: z.string().uuid(),
  bodyMd: z.string().trim().min(1).max(4000),
});

export const commentIdSchema = z.object({ commentId: z.string().uuid() });

// ---------------------------------------------------------------------------
// Audit log (append-only, owner-visible)
// ---------------------------------------------------------------------------

export const auditActionSchema = z.enum([
  'member.added',
  'member.role_changed',
  'member.removed',
  'invitation.created',
  'invitation.revoked',
  'invitation.accepted',
  'automation.created',
  'automation.updated',
  'automation.deleted',
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

export const auditEventDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  action: auditActionSchema,
  actorUserId: z.string().uuid().nullable(),
  actorLabel: z.string().nullable(),
  targetUserId: z.string().uuid().nullable(),
  targetLabel: z.string().nullable(),
  /** Action-specific detail: role before/after, invited email, ... */
  details: z.record(z.string(), z.string()).nullable(),
  createdAt: z.string(),
});
export type AuditEventDTO = z.infer<typeof auditEventDTOSchema>;

export const listAuditEventsInputSchema = z.object({
  workspaceId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(25),
});

// ---------------------------------------------------------------------------
// Email invitations
// ---------------------------------------------------------------------------

export const invitationStatusSchema = z.enum([
  'pending',
  'accepted',
  'revoked',
  'expired',
]);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

export const invitationDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  email: z.string(),
  role: z.enum(['editor', 'reader']),
  status: invitationStatusSchema,
  invitedByLabel: z.string().nullable(),
  expiresAt: z.string(),
  createdAt: z.string(),
  acceptedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
});
export type InvitationDTO = z.infer<typeof invitationDTOSchema>;

export const createdInvitationSchema = invitationDTOSchema.extend({
  /**
   * Full accept URL including the token. Returned exactly once, and only when
   * the deployment has no SMTP delivery configured (otherwise it is emailed).
   */
  url: z.string().nullable(),
  /** True when the message was handed to the mail server. */
  delivered: z.boolean(),
});
export type CreatedInvitation = z.infer<typeof createdInvitationSchema>;

export const createInvitationInputSchema = z.object({
  workspaceId: z.string().uuid(),
  email: z.string().trim().email().max(200),
  role: z.enum(['editor', 'reader']).default('reader'),
  /** Days until the link stops working; clamped to 1..30 by the service. */
  expiresInDays: z.number().int().min(1).max(30).optional(),
});
export type CreateInvitationInput = z.infer<typeof createInvitationInputSchema>;

export const invitationIdSchema = z.object({ invitationId: z.string().uuid() });

export const listInvitationsInputSchema = z.object({
  workspaceId: z.string().uuid(),
  /** Include accepted/revoked/expired rows, not just pending ones. */
  includeResolved: z.boolean().default(true),
});

/** Public preview of an invite link, rendered before the user has a session. */
export const invitationPreviewSchema = z.object({
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  email: z.string(),
  role: z.enum(['editor', 'reader']),
  status: invitationStatusSchema,
  expiresAt: z.string(),
  /** True when an account for the invited address already exists. */
  accountExists: z.boolean(),
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const acceptInvitationInputSchema = z.object({
  token: z.string().trim().min(20).max(200),
  /** Required when the invited address has no account yet. */
  password: z.string().min(8).max(200),
  name: z.string().trim().max(80).optional(),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationInputSchema>;
