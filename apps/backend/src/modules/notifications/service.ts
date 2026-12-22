import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { NotificationDTO } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  notifications,
  workspaceMembers,
  workspaces,
} from '../../platform/db/schema/index.js';
import { sanitizeForLog } from '../../shared/multer.js';

export type NotificationKind =
  'comment' | 'document' | 'membership' | 'system' | 'tutor';

function toDTO(row: {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationDTO {
  return {
    id: row.id,
    kind: row.kind as NotificationKind,
    title: row.title,
    body: row.body,
    href: row.href,
    read: row.readAt != null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/**
 * Record a notification for one or more recipients.
 *
 * Never throws: a notification is a courtesy, and failing the action that caused
 * it (a comment, an indexing failure) because the bell could not be rung would be
 * the wrong trade. Failures are logged instead.
 */
export async function notify(params: {
  userIds: readonly string[];
  kind: NotificationKind;
  title: string;
  body?: string | null;
  href?: string | null;
}): Promise<void> {
  const recipients = [...new Set(params.userIds)].filter(
    (id) => typeof id === 'string' && id !== '',
  );
  if (recipients.length === 0) return;
  try {
    await db.insert(notifications).values(
      recipients.map((userId) => ({
        userId,
        kind: params.kind,
        title: params.title,
        body: params.body ?? null,
        href: params.href ?? null,
      })),
    );
  } catch (error) {
    console.warn('[notifications] could not record:', sanitizeForLog(error));
  }
}

/** Everyone who can read a topic, excluding the actor who caused the event. */
export async function topicAudience(
  workspaceId: string,
  excludeUserId?: string,
): Promise<string[]> {
  const [workspace] = await db
    .select({ ownerId: workspaces.userId })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace) return [];
  const members = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));
  const ids = [workspace.ownerId, ...members.map((row) => row.userId)];
  return [...new Set(ids)].filter((id) => id !== excludeUserId);
}

/** Recent notifications with the unread count, for the bell. */
export async function listNotifications(
  userId: string,
  limit = 30,
): Promise<{ items: NotificationDTO[]; unread: number }> {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  const [count] = await db
    .select({ unread: sql<number>`COUNT(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return {
    items: rows.map(toDTO),
    unread: Number(count?.unread ?? 0),
  };
}

export async function markNotificationsRead(
  userId: string,
  ids?: readonly string[],
): Promise<{ updated: number }> {
  const updated = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      ids && ids.length > 0
        ? and(
            eq(notifications.userId, userId),
            inArray(notifications.id, [...ids]),
            isNull(notifications.readAt),
          )
        : and(eq(notifications.userId, userId), isNull(notifications.readAt)),
    )
    .returning({ id: notifications.id });
  return { updated: updated.length };
}
