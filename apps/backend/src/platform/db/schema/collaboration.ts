import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { AuditAction } from '@nexus/contracts';
import { users } from './auth.js';
import { workspaceRoleEnum } from './enums.js';
import { workspaces } from './workspaces.js';

/**
 * Collaboration tables (Phase 11a, issue #102/#103, ADR 0007).
 *
 * Comments hang off a note or a highlight by `(target_kind, target_id)`
 * instead of two nullable FK columns: the anchor set is expected to grow
 * (chat messages, quiz questions) and one partial index per kind keeps the
 * lookups cheap. Deletes cascade with the note/highlight, so the comment
 * routes only have to enforce the workspace guard.
 */
export const comments = pgTable(
  'comments',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    targetKind: text('target_kind').notNull(),
    targetId: uuid('target_id').notNull(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bodyMd: text('body_md').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('comments_target_idx').on(
      table.workspaceId,
      table.targetKind,
      table.targetId,
      table.createdAt,
    ),
  ],
);

/**
 * Append-only membership/invitation log. A database trigger rejects UPDATE and
 * DELETE (migration 0022), so an audit trail cannot be rewritten even by a
 * future code path that forgets: the guarantee is enforced by Postgres, not by
 * convention.
 */
export const workspaceAuditEvents = pgTable(
  'workspace_audit_events',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    action: text('action').$type<AuditAction>().notNull(),
    /**
     * Ids and labels are historical facts captured at write time, not live
     * references: an audit row must not change (or fail to delete an account)
     * when the person it names is removed. Hence no foreign keys here, and the
     * append-only trigger cannot be defeated by a cascade.
     */
    actorUserId: uuid('actor_user_id'),
    actorLabel: text('actor_label'),
    targetUserId: uuid('target_user_id'),
    targetLabel: text('target_label'),
    details: jsonb('details').$type<Record<string, string> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('workspace_audit_events_workspace_idx').on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);

/**
 * Pending invitations (issue #103). The token is hashed (sha256) at rest and
 * only the invited address can redeem it; `acceptedAt` makes it single use.
 */
export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: workspaceRoleEnum('role').notNull().default('reader'),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedBy: uuid('accepted_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('workspace_invitations_workspace_idx').on(
      table.workspaceId,
      table.createdAt,
    ),
    index('workspace_invitations_email_idx').on(table.email),
    // At most one *pending* invitation per address and workspace: re-inviting
    // must revoke the previous link instead of silently leaving two valid ones.
    uniqueIndex('workspace_invitations_pending_idx')
      .on(table.workspaceId, table.email)
      .where(sql`accepted_at IS NULL AND revoked_at IS NULL`),
  ],
);
