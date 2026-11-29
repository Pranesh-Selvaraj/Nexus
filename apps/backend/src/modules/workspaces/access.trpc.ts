import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';

import {
  capabilitiesForKind,
  type TopicCapabilities,
  type WorkspaceRole,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaces } from '../../platform/db/schema/index.js';
import { assertWorkspaceAccess } from './access.service.js';
import { ApiError } from '../../platform/errors.js';

/** tRPC flavour of the workspace access guard (ApiError -> TRPCError). */
export async function assertWorkspaceAccessTrpc(
  userId: string,
  workspaceId: string,
  minRole: WorkspaceRole = 'reader',
): Promise<WorkspaceRole> {
  try {
    return await assertWorkspaceAccess(userId, workspaceId, minRole);
  } catch (err) {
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
}

/**
 * Refuse a call when the topic's kind does not have this capability (issue #150).
 *
 * The UI already hides the feature, but the API must not rely on the UI: a
 * language-only endpoint reached against a technology topic is a bug or a
 * probe, and "the button was hidden" is not an authorisation rule.
 */
export async function assertWorkspaceCapability(
  userId: string,
  workspaceId: string,
  capability: keyof TopicCapabilities,
): Promise<void> {
  await assertWorkspaceAccessTrpc(userId, workspaceId, 'reader');
  const [row] = await db
    .select({ kind: workspaces.kind })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const capabilities = capabilitiesForKind(row?.kind);
  if (!capabilities[capability]) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'This topic does not have that feature',
    });
  }
}
