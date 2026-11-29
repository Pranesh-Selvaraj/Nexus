import { desc, eq, inArray } from 'drizzle-orm';

import type { AuditAction, AuditEventDTO } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { users, workspaceAuditEvents } from '../../platform/db/schema/index.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';

/**
 * Membership and invitation audit trail (issue #102, ADR 0007).
 *
 * Writes happen next to the mutation that caused them, inside the same
 * request. The row stores the actor/target *labels* as they were at that
 * moment, so it needs no foreign keys and cannot be rewritten by an account
 * deletion. The table refuses UPDATE and DELETE (trigger in migration 0022);
 * reads are owner-only because the log names people and roles.
 */

/**
 * The write side of a transaction, so the audit row commits with the change it
 * describes instead of being a best-effort follow-up.
 */
export type AuditTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface AuditInput {
  workspaceId: string;
  action: AuditAction;
  actorUserId: string | null;
  targetUserId?: string | null;
  /** Overrides the resolved label, e.g. the invited address. */
  targetLabel?: string;
  details?: Record<string, string> | null;
}

const label = (name: string | null, email: string): string =>
  name?.trim() || email;

async function labelsFor(
  userIds: Array<string | null>,
): Promise<Map<string, string>> {
  const wanted = [
    ...new Set(userIds.filter((id): id is string => Boolean(id))),
  ];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(inArray(users.id, wanted));
  return new Map(rows.map((row) => [row.id, label(row.name, row.email)]));
}

/**
 * Append one event inside the caller's transaction: the audit row and the
 * membership/invitation change commit or roll back together, so a mutation can
 * never exist without its history entry.
 */
export async function recordAuditEvent(
  tx: AuditTx,
  input: AuditInput,
): Promise<void> {
  const labels = await labelsFor([
    input.actorUserId,
    input.targetUserId ?? null,
  ]);
  await tx.insert(workspaceAuditEvents).values({
    workspaceId: input.workspaceId,
    action: input.action,
    actorUserId: input.actorUserId,
    actorLabel: input.actorUserId
      ? (labels.get(input.actorUserId) ?? null)
      : null,
    targetUserId: input.targetUserId ?? null,
    targetLabel:
      input.targetLabel ??
      (input.targetUserId ? (labels.get(input.targetUserId) ?? null) : null) ??
      null,
    details: input.details ?? null,
  });
}

export async function listAuditEvents(
  userId: string,
  workspaceId: string,
  limit: number,
): Promise<AuditEventDTO[]> {
  await assertWorkspaceAccess(userId, workspaceId, 'owner');
  const rows = await db
    .select()
    .from(workspaceAuditEvents)
    .where(eq(workspaceAuditEvents.workspaceId, workspaceId))
    .orderBy(desc(workspaceAuditEvents.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    action: row.action,
    actorUserId: row.actorUserId,
    actorLabel: row.actorLabel,
    targetUserId: row.targetUserId,
    targetLabel: row.targetLabel,
    details: row.details ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
  }));
}
