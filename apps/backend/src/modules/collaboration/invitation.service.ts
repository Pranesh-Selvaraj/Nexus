import { createHash, randomBytes } from 'node:crypto';

import { and, desc, eq, isNull } from 'drizzle-orm';

import type {
  CreatedInvitation,
  CreateInvitationInput,
  InvitationDTO,
  InvitationPreview,
  InvitationStatus,
  WorkspaceRole,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { config } from '../../platform/config.js';
import { appBaseUrl, mailEnabled, sendMail } from '../../platform/mail.js';
import {
  users,
  workspaceInvitations,
  workspaceMembers,
  workspaces,
} from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { hashPassword, verifyPassword } from '../../platform/auth/service.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import { recordAuditEvent } from './audit.service.js';

/**
 * Email invitations (issue #103).
 *
 * The token is `nxi_<43 chars of base64url>`, sent once (by mail, or shown to
 * the owner when this deployment has no SMTP configured) and stored only as a
 * sha256 hash. Redemption is single use: `accepted_at` is set in the same
 * update that adds the membership, so a replayed link finds an accepted row.
 */
const TOKEN_BYTES = 32;
export const INVITE_TOKEN_PATTERN = /^nxi_[A-Za-z0-9_-]{32,}$/;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newToken(): string {
  return `nxi_${randomBytes(TOKEN_BYTES).toString('base64url')}`;
}

type InvitationRow = typeof workspaceInvitations.$inferSelect;

export function invitationStatus(
  row: InvitationRow,
  now = new Date(),
): InvitationStatus {
  if (row.acceptedAt) return 'accepted';
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'pending';
}

function label(name: string | null, email: string | null): string | null {
  return name?.trim() || email || null;
}

function toDTO(
  row: InvitationRow,
  inviter: { name: string | null; email: string } | null,
): InvitationDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    email: row.email,
    role: row.role === 'editor' ? 'editor' : 'reader',
    status: invitationStatus(row),
    invitedByLabel: inviter ? label(inviter.name, inviter.email) : null,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: new Date(row.createdAt).toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

const normaliseEmail = (value: string): string => value.trim().toLowerCase();

export async function createInvitation(
  actorId: string,
  input: CreateInvitationInput,
): Promise<CreatedInvitation> {
  await assertWorkspaceAccess(actorId, input.workspaceId, 'owner');
  const email = normaliseEmail(input.email);

  const [workspace] = await db
    .select({ name: workspaces.name, ownerId: workspaces.userId })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);
  if (!workspace) throw new ApiError('Workspace not found', 404);

  const [existingUser] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existingUser?.id === workspace.ownerId) {
    throw new ApiError('That person already owns this topic', 400);
  }
  if (existingUser) {
    const [membership] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, existingUser.id),
        ),
      )
      .limit(1);
    if (membership) {
      throw new ApiError(
        'That person is already a member. Change their role instead.',
        400,
      );
    }
  }

  const token = newToken();
  const ttlDays = input.expiresInDays ?? config.invites.ttlDays;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const created = await db.transaction(async (tx) => {
    // A re-invite replaces the previous link rather than leaving two live ones.
    await tx
      .update(workspaceInvitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(workspaceInvitations.workspaceId, input.workspaceId),
          eq(workspaceInvitations.email, email),
          isNull(workspaceInvitations.acceptedAt),
          isNull(workspaceInvitations.revokedAt),
        ),
      );
    const [inserted] = await tx
      .insert(workspaceInvitations)
      .values({
        workspaceId: input.workspaceId,
        email,
        role: input.role ?? 'reader',
        tokenHash: hashToken(token),
        invitedBy: actorId,
        expiresAt,
      })
      .onConflictDoNothing()
      .returning();
    // The partial unique index means a concurrent invite for the same address
    // lost the race; report it instead of returning a 500.
    if (!inserted) {
      throw new ApiError(
        'An invitation for that address is already pending',
        409,
      );
    }
    await recordAuditEvent(tx, {
      workspaceId: input.workspaceId,
      action: 'invitation.created',
      actorUserId: actorId,
      targetLabel: email,
      details: { email, role: inserted.role, ttlDays: String(ttlDays) },
    });
    return inserted;
  });

  const url = `${appBaseUrl()}/invite/${token}`;
  const invitation = toDTO(created, null);
  const delivered = mailEnabled()
    ? (
        await sendMail({
          to: email,
          subject: `You are invited to ${workspace.name} on Nexus`,
          text: [
            `You have been invited to join the topic "${workspace.name}" as a ${created.role}.`,
            '',
            `Open this link to accept: ${url}`,
            '',
            `The link is single use and expires ${expiresAt.toISOString()}.`,
          ].join('\n'),
        })
      ).delivered
    : false;

  return {
    ...invitation,
    // The link is a credential: only returned when it could not be mailed.
    url: delivered ? null : url,
    delivered,
  };
}

export async function listInvitations(
  actorId: string,
  workspaceId: string,
  includeResolved: boolean,
): Promise<InvitationDTO[]> {
  await assertWorkspaceAccess(actorId, workspaceId, 'owner');
  const rows = await db
    .select({
      invitation: workspaceInvitations,
      inviterName: users.name,
      inviterEmail: users.email,
    })
    .from(workspaceInvitations)
    .leftJoin(users, eq(users.id, workspaceInvitations.invitedBy))
    .where(eq(workspaceInvitations.workspaceId, workspaceId))
    .orderBy(desc(workspaceInvitations.createdAt))
    .limit(100);
  const mapped = rows.map((row) =>
    toDTO(
      row.invitation,
      row.inviterEmail
        ? { name: row.inviterName, email: row.inviterEmail }
        : null,
    ),
  );
  return includeResolved
    ? mapped
    : mapped.filter((invitation) => invitation.status === 'pending');
}

export async function revokeInvitation(
  actorId: string,
  invitationId: string,
): Promise<{ revoked: boolean }> {
  const [row] = await db
    .select()
    .from(workspaceInvitations)
    .where(eq(workspaceInvitations.id, invitationId))
    .limit(1);
  if (!row) throw new ApiError('Invitation not found', 404);
  await assertWorkspaceAccess(actorId, row.workspaceId, 'owner');
  if (invitationStatus(row) !== 'pending') {
    throw new ApiError('This invitation is no longer pending', 400);
  }
  await db.transaction(async (tx) => {
    await tx
      .update(workspaceInvitations)
      .set({ revokedAt: new Date() })
      .where(eq(workspaceInvitations.id, invitationId));
    await recordAuditEvent(tx, {
      workspaceId: row.workspaceId,
      action: 'invitation.revoked',
      actorUserId: actorId,
      targetLabel: row.email,
      details: { email: row.email },
    });
  });
  return { revoked: true };
}

async function findByToken(token: string): Promise<InvitationRow | null> {
  if (!INVITE_TOKEN_PATTERN.test(token)) return null;
  const [row] = await db
    .select()
    .from(workspaceInvitations)
    .where(eq(workspaceInvitations.tokenHash, hashToken(token)))
    .limit(1);
  return row ?? null;
}

export async function previewInvitation(
  token: string,
): Promise<InvitationPreview> {
  const row = await findByToken(token);
  // An unknown token and a tampered one are the same answer: nothing to see.
  if (!row) throw new ApiError('This invitation link is not valid', 404);
  const [workspace] = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, row.workspaceId))
    .limit(1);
  const [account] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, row.email))
    .limit(1);
  return {
    workspaceId: row.workspaceId,
    workspaceName: workspace?.name ?? 'a Nexus topic',
    email: row.email,
    role: row.role === 'editor' ? 'editor' : 'reader',
    status: invitationStatus(row),
    expiresAt: row.expiresAt.toISOString(),
    accountExists: Boolean(account),
  };
}

export interface AcceptedInvitation {
  user: { id: string; email: string; name: string | null };
  workspaceId: string;
  role: WorkspaceRole;
}

/**
 * Redeem a link: create the account when the address has none, add (or update)
 * the membership with the invited role, mark the invitation accepted and
 * return the account so the route can open a session.
 *
 * `ALLOW_REGISTRATION` does not apply: an owner explicitly invited this
 * address, which is a narrower permission than open sign-up.
 */
export async function acceptInvitation(input: {
  token: string;
  password: string;
  name?: string;
}): Promise<AcceptedInvitation> {
  const row = await findByToken(input.token);
  if (!row) throw new ApiError('This invitation link is not valid', 404);
  const status = invitationStatus(row);
  if (status === 'accepted') {
    throw new ApiError('This invitation has already been used', 409);
  }
  if (status === 'revoked') {
    throw new ApiError('This invitation was revoked by the owner', 410);
  }
  if (status === 'expired') {
    throw new ApiError('This invitation has expired', 410);
  }

  const [existing] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, row.email))
    .limit(1);

  let account: { id: string; email: string; name: string | null };
  if (existing) {
    if (!(await verifyPassword(input.password, existing.passwordHash))) {
      throw new ApiError(
        'An account already uses this address. Enter its password to accept.',
        401,
      );
    }
    account = { id: existing.id, email: existing.email, name: existing.name };
  } else {
    const displayName = input.name?.trim()
      ? input.name.trim().slice(0, 80)
      : row.email.split('@')[0];
    const [created] = await db
      .insert(users)
      .values({
        email: row.email,
        name: displayName,
        passwordHash: await hashPassword(input.password),
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, name: users.name });
    if (created) {
      account = created;
    } else {
      // Lost a race with a concurrent registration: fall back to the account
      // that now exists, which must prove it owns the address.
      const [winner] = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.email, row.email))
        .limit(1);
      if (
        !winner ||
        !(await verifyPassword(input.password, winner.passwordHash))
      ) {
        throw new ApiError('An account already uses this address', 409);
      }
      account = { id: winner.id, email: winner.email, name: winner.name };
    }
  }

  await db.transaction(async (tx) => {
    // Claiming the invitation first makes the redemption single use even when
    // two tabs submit at once: the loser's update matches no row and the whole
    // transaction (membership included) rolls back.
    const accepted = await tx
      .update(workspaceInvitations)
      .set({ acceptedAt: new Date(), acceptedBy: account.id })
      .where(
        and(
          eq(workspaceInvitations.id, row.id),
          isNull(workspaceInvitations.acceptedAt),
          isNull(workspaceInvitations.revokedAt),
        ),
      )
      .returning({ id: workspaceInvitations.id });
    if (accepted.length === 0) {
      throw new ApiError('This invitation has already been used', 409);
    }
    await tx
      .insert(workspaceMembers)
      .values({
        workspaceId: row.workspaceId,
        userId: account.id,
        role: row.role,
      })
      .onConflictDoUpdate({
        target: [workspaceMembers.workspaceId, workspaceMembers.userId],
        set: { role: row.role },
      });
    await recordAuditEvent(tx, {
      workspaceId: row.workspaceId,
      action: 'invitation.accepted',
      actorUserId: account.id,
      targetUserId: account.id,
      targetLabel: row.email,
      details: { email: row.email, role: row.role },
    });
  });

  return { user: account, workspaceId: row.workspaceId, role: row.role };
}
