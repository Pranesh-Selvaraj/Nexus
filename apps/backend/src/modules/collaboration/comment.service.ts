import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type {
  CommentDTO,
  CommentTargetKind,
  CreateCommentInput,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  comments,
  highlights,
  notes,
  users,
} from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import { notify, topicAudience } from '../notifications/service.js';

type CommentRow = typeof comments.$inferSelect;

function toDTO(
  row: CommentRow,
  viewer: { userId: string; role: 'owner' | 'editor' | 'reader' },
  author: { email: string; name: string | null },
): CommentDTO {
  const mine = row.authorId === viewer.userId;
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    targetKind: row.targetKind as CommentTargetKind,
    targetId: row.targetId,
    authorId: row.authorId,
    authorName: author.name,
    authorEmail: author.email,
    mine,
    // Authors edit and delete their own comments; owners can remove any
    // comment for moderation. Editors and readers have no extra power.
    canDelete: mine || viewer.role === 'owner',
    bodyMd: row.bodyMd,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/**
 * Confirm the anchor exists in this workspace before a comment is stored.
 * Without it a reader could attach comments to a note id from another topic
 * and read the reply counts through a guessed id.
 */
async function assertTarget(
  workspaceId: string,
  targetKind: CommentTargetKind,
  targetId: string,
): Promise<void> {
  if (targetKind === 'note') {
    const [row] = await db
      .select({ id: notes.id })
      .from(notes)
      .where(and(eq(notes.id, targetId), eq(notes.workspaceId, workspaceId)))
      .limit(1);
    if (!row) throw new ApiError('Note not found in this workspace', 404);
    return;
  }
  const [row] = await db
    .select({ id: highlights.id })
    .from(highlights)
    .where(
      and(eq(highlights.id, targetId), eq(highlights.workspaceId, workspaceId)),
    )
    .limit(1);
  if (!row) throw new ApiError('Highlight not found in this workspace', 404);
}

export async function listComments(
  userId: string,
  input: {
    workspaceId: string;
    targetKind: CommentTargetKind;
    targetId: string;
  },
): Promise<CommentDTO[]> {
  const role = await assertWorkspaceAccess(userId, input.workspaceId);
  await assertTarget(input.workspaceId, input.targetKind, input.targetId);
  const rows = await db
    .select({ comment: comments, email: users.email, name: users.name })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(
      and(
        eq(comments.workspaceId, input.workspaceId),
        eq(comments.targetKind, input.targetKind),
        eq(comments.targetId, input.targetId),
      ),
    )
    .orderBy(asc(comments.createdAt))
    .limit(500);
  return rows.map((row) =>
    toDTO(row.comment, { userId, role }, { email: row.email, name: row.name }),
  );
}

export async function createComment(
  userId: string,
  input: CreateCommentInput,
): Promise<CommentDTO> {
  // Readers participate: a comment does not change the topic's material, and
  // discussion is exactly what a shared topic is for (ADR 0007).
  const role = await assertWorkspaceAccess(userId, input.workspaceId);
  await assertTarget(input.workspaceId, input.targetKind, input.targetId);
  const [created] = await db
    .insert(comments)
    .values({
      workspaceId: input.workspaceId,
      targetKind: input.targetKind,
      targetId: input.targetId,
      authorId: userId,
      bodyMd: input.bodyMd,
    })
    .returning();
  if (!created) throw new ApiError('Could not save the comment', 500);
  const [author] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  // Everyone else who can read this topic gets one line: a discussion is the
  // reason a shared topic exists, and it should not require polling.
  void (async () => {
    const audience = await topicAudience(input.workspaceId, userId);
    const preview = input.bodyMd.replace(/\s+/g, ' ').trim().slice(0, 140);
    await notify({
      userIds: audience,
      kind: 'comment',
      title: `${author?.name || author?.email || 'Someone'} commented in this topic`,
      body: preview,
      href: `/topics/${input.workspaceId}/practice/notes`,
    });
  })();
  return toDTO(
    created,
    { userId, role },
    { email: author?.email ?? '', name: author?.name ?? null },
  );
}

async function loadComment(commentId: string) {
  const [row] = await db
    .select({
      comment: comments,
      email: users.email,
      name: users.name,
    })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, commentId))
    .limit(1);
  return row;
}

export async function updateComment(
  userId: string,
  commentId: string,
  bodyMd: string,
): Promise<CommentDTO> {
  const row = await loadComment(commentId);
  if (!row) throw new ApiError('Comment not found', 404);
  const role = await assertWorkspaceAccess(userId, row.comment.workspaceId);
  if (row.comment.authorId !== userId) {
    throw new ApiError('Only the author can edit this comment', 403);
  }
  const [updated] = await db
    .update(comments)
    .set({ bodyMd, updatedAt: new Date() })
    .where(eq(comments.id, commentId))
    .returning();
  if (!updated) throw new ApiError('Comment not found', 404);
  return toDTO(updated, { userId, role }, { email: row.email, name: row.name });
}

export async function deleteComment(
  userId: string,
  commentId: string,
): Promise<{ deleted: boolean }> {
  const row = await loadComment(commentId);
  if (!row) throw new ApiError('Comment not found', 404);
  const role = await assertWorkspaceAccess(userId, row.comment.workspaceId);
  const allowed = row.comment.authorId === userId || role === 'owner';
  if (!allowed) {
    throw new ApiError('Only the author or the owner can delete it', 403);
  }
  await db.delete(comments).where(eq(comments.id, commentId));
  return { deleted: true };
}

/**
 * Comment counts for a list of notes or highlights in one query, so the notes
 * panel can show a badge without an N+1 request per row.
 */
export async function commentCounts(
  /** Omit for a cross-workspace query: ids are UUIDs, so the filter is optional. */
  workspaceId: string | undefined,
  targetKind: CommentTargetKind,
  targetIds: string[],
): Promise<Record<string, number>> {
  if (targetIds.length === 0) return {};
  const rows = await db
    .select({
      targetId: comments.targetId,
      count: sql<number>`COUNT(*)::int`,
    })
    .from(comments)
    .where(
      and(
        workspaceId ? eq(comments.workspaceId, workspaceId) : undefined,
        eq(comments.targetKind, targetKind),
        inArray(comments.targetId, targetIds),
      ),
    )
    .groupBy(comments.targetId);
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.targetId] = Number(row.count);
  return counts;
}
