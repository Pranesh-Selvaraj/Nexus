import { TRPCError } from '@trpc/server';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  assignFolderInputSchema,
  folderIdSchema,
  folderNameSchema,
  type FolderDTO,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { folderAssignments, folders } from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { workspaceRoleFor } from './access.service.js';

/**
 * Personal folders for the sidebar (issue #137).
 *
 * Every procedure is scoped to `ctx.user.id` first: a folder is a private note
 * to yourself about where a topic lives, so there is no admin view and no
 * cross-user listing. Deleting a folder drops its assignments (the schema
 * cascades) and leaves the topics untouched — deleting a folder must never
 * delete what is inside it.
 */
export const foldersRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }): Promise<FolderDTO[]> => {
    const rows = await db
      .select()
      .from(folders)
      .where(eq(folders.userId, ctx.user.id))
      .orderBy(asc(folders.position), asc(folders.createdAt));
    if (rows.length === 0) return [];

    const assignments = await db
      .select({
        folderId: folderAssignments.folderId,
        workspaceId: folderAssignments.workspaceId,
      })
      .from(folderAssignments)
      .innerJoin(
        folders,
        and(
          eq(folders.id, folderAssignments.folderId),
          eq(folders.userId, ctx.user.id),
        ),
      )
      .where(eq(folderAssignments.userId, ctx.user.id));

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      position: row.position,
      workspaceIds: assignments
        .filter((assignment) => assignment.folderId === row.id)
        .map((assignment) => assignment.workspaceId),
    }));
  }),

  create: protectedProcedure
    .input(folderNameSchema)
    .mutation(async ({ ctx, input }): Promise<FolderDTO> => {
      const existing = await db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(eq(folders.userId, ctx.user.id), eq(folders.name, input.name)),
        )
        .limit(1);
      if (existing.length > 0) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'A folder with that name already exists',
        });
      }
      // Append at the end: `position` is an int column, so the next slot is
      // max+1 rather than a timestamp.
      const [next] = await db
        .select({
          position: sql<number>`coalesce(max(${folders.position}), 0) + 1`,
        })
        .from(folders)
        .where(eq(folders.userId, ctx.user.id));
      const [created] = await db
        .insert(folders)
        .values({
          userId: ctx.user.id,
          name: input.name,
          position: Number(next?.position ?? 1),
        })
        .returning();
      if (!created) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      return {
        id: created.id,
        name: created.name,
        position: created.position,
        workspaceIds: [],
      };
    }),

  rename: protectedProcedure
    .input(folderIdSchema.extend(folderNameSchema.shape))
    .mutation(async ({ ctx, input }): Promise<FolderDTO> => {
      const [updated] = await db
        .update(folders)
        .set({ name: input.name })
        .where(
          and(eq(folders.id, input.folderId), eq(folders.userId, ctx.user.id)),
        )
        .returning();
      if (!updated) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Folder not found' });
      }
      const assignments = await db
        .select({ workspaceId: folderAssignments.workspaceId })
        .from(folderAssignments)
        .where(
          and(
            eq(folderAssignments.folderId, updated.id),
            eq(folderAssignments.userId, ctx.user.id),
          ),
        );
      return {
        id: updated.id,
        name: updated.name,
        position: updated.position,
        workspaceIds: assignments.map((row) => row.workspaceId),
      };
    }),

  delete: protectedProcedure
    .input(folderIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [deleted] = await db
        .delete(folders)
        .where(
          and(eq(folders.id, input.folderId), eq(folders.userId, ctx.user.id)),
        )
        .returning({ id: folders.id });
      if (!deleted) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Folder not found' });
      }
      return { deleted: true };
    }),

  /** File a topic into a folder (or back under "No folder"). */
  assign: protectedProcedure
    .input(assignFolderInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ folderId: string | null }> => {
      // The topic must be readable by the caller, so a foreign workspace id
      // cannot be filed at all. A missing and a foreign workspace are both
      // NOT_FOUND, so ids cannot be probed.
      const role = await workspaceRoleFor(ctx.user.id, input.workspaceId);
      if (!role) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Workspace not found',
        });
      }

      if (input.folderId === null) {
        await db
          .delete(folderAssignments)
          .where(
            and(
              eq(folderAssignments.userId, ctx.user.id),
              eq(folderAssignments.workspaceId, input.workspaceId),
            ),
          );
        return { folderId: null };
      }

      // The folder must belong to the caller.
      const [folder] = await db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(eq(folders.id, input.folderId), eq(folders.userId, ctx.user.id)),
        )
        .limit(1);
      if (!folder) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Folder not found' });
      }

      await db
        .insert(folderAssignments)
        .values({
          userId: ctx.user.id,
          workspaceId: input.workspaceId,
          folderId: input.folderId,
        })
        .onConflictDoUpdate({
          target: [folderAssignments.userId, folderAssignments.workspaceId],
          set: { folderId: input.folderId },
        });
      return { folderId: input.folderId };
    }),
});
