import { TRPCError } from '@trpc/server';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { SharedSourceDTO } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  documents,
  workspaceShares,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { workspaceAccessPredicate } from './access.service.js';
import { assertWorkspaceAccessTrpc } from './access.trpc.js';
import { assertSharingEnabled } from './feature.js';
import { toDocumentDTO } from '../../shared/dto.js';

/**
 * Sources shared between workspaces.
 *
 * There is no separate "collection" entity: any topic can use another topic's
 * sources, which is the same relationship a collection used to be — just without
 * a second noun, a second gallery and a second permission model to explain. The
 * source keeps its members, documents and conversations; the reader searches its
 * chunks and nothing is copied.
 *
 * Sharing is **one level deep**: a workspace that is itself using shared sources
 * cannot be shared onward. That keeps retrieval one extra lookup instead of a
 * graph walk, and gives an honest error rather than a silent cycle.
 */
function toSharedSource(row: {
  id: string;
  name: string;
  description: string | null;
  documentCount: number;
}): SharedSourceDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    documentCount: Number(row.documentCount),
  };
}

// Plain SQL naming both sides: inside a select on `workspaces`, drizzle renders
// interpolated columns unqualified, so a correlated subquery would compare
// `documents.workspace_id` with `documents.id` and always count zero.
const documentCount = sql<number>`(
  SELECT COUNT(*)::int
  FROM documents d
  WHERE d.workspace_id = workspaces.id
    AND d.deleted_at IS NULL
)`;

const sourceCount = sql<number>`(
  SELECT COUNT(*)::int
  FROM workspace_shares s
  WHERE s.workspace_id = workspaces.id
)`;

export const sharingRouter = t.router({
  /** What this workspace uses, and what it could use. */
  list: protectedProcedure
    .input(z.object({ topicId: z.string().uuid() }))
    .query(
      async ({
        ctx,
        input,
      }): Promise<{
        shared: SharedSourceDTO[];
        attachable: SharedSourceDTO[];
        /** Why the attach list may be empty, when it is. */
        blocked: 'none' | 'shares_own' | null;
      }> => {
        await assertSharingEnabled();
        await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'reader');

        const sharedRows = await db
          .select({
            id: workspaces.id,
            name: workspaces.name,
            description: workspaces.description,
            documentCount,
          })
          .from(workspaceShares)
          .innerJoin(
            workspaces,
            eq(workspaces.id, workspaceShares.sourceWorkspaceId),
          )
          .where(eq(workspaceShares.workspaceId, input.topicId))
          .orderBy(workspaces.name);

        const ownShares = await db
          .select({ id: workspaceShares.sourceWorkspaceId })
          .from(workspaceShares)
          .where(eq(workspaceShares.workspaceId, input.topicId));
        if (ownShares.length > 0) {
          return {
            shared: sharedRows.map(toSharedSource),
            attachable: [],
            blocked: 'shares_own',
          };
        }

        const candidates = await db
          .select({
            id: workspaces.id,
            name: workspaces.name,
            description: workspaces.description,
            documentCount,
            sourceCount,
          })
          .from(workspaces)
          .where(
            and(
              ne(workspaces.id, input.topicId),
              workspaceAccessPredicate(ctx.user!.id),
              sql`${workspaces.id} NOT IN (
                SELECT s.source_workspace_id FROM workspace_shares s
                WHERE s.workspace_id = ${input.topicId}
              )`,
            ),
          )
          .orderBy(workspaces.name);

        return {
          shared: sharedRows.map(toSharedSource),
          attachable: candidates
            // Only workspaces that actually have sources, and that are not
            // themselves using shared sources (one level deep).
            .filter((row) => Number(row.sourceCount) === 0)
            .map(toSharedSource),
          blocked: null,
        };
      },
    ),

  /**
   * Use another workspace's sources here. Read access to the source is enough:
   * sharing grants the topic's retrieval, not write access to the source.
   */
  attach: protectedProcedure
    .input(
      z.object({
        topicId: z.string().uuid(),
        sourceWorkspaceId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ attached: boolean }> => {
      await assertSharingEnabled();
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'editor');
      if (input.topicId === input.sourceWorkspaceId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'A workspace cannot use its own sources as shared sources',
        });
      }
      const [source] = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, input.sourceWorkspaceId),
            workspaceAccessPredicate(ctx.user!.id),
          ),
        )
        .limit(1);
      if (!source) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Topic not found' });
      }
      // One level deep: refuse rather than build a chain retrieval would have to
      // walk (and might cycle).
      const [usesSources] = await db
        .select({ id: workspaceShares.sourceWorkspaceId })
        .from(workspaceShares)
        .where(eq(workspaceShares.workspaceId, input.sourceWorkspaceId))
        .limit(1);
      if (usesSources) {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'That topic is itself using shared sources. Share the topic the sources come from instead.',
        });
      }
      await db
        .insert(workspaceShares)
        .values({
          workspaceId: input.topicId,
          sourceWorkspaceId: input.sourceWorkspaceId,
        })
        .onConflictDoNothing();
      return { attached: true };
    }),

  detach: protectedProcedure
    .input(
      z.object({
        topicId: z.string().uuid(),
        sourceWorkspaceId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ detached: boolean }> => {
      await assertSharingEnabled();
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'editor');
      await db
        .delete(workspaceShares)
        .where(
          and(
            eq(workspaceShares.workspaceId, input.topicId),
            eq(workspaceShares.sourceWorkspaceId, input.sourceWorkspaceId),
          ),
        );
      return { detached: true };
    }),

  /** Sources from shared workspaces, read-only in the workspace that uses them. */
  documents: protectedProcedure
    .input(z.object({ topicId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertSharingEnabled();
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'reader');
      const attached = await db
        .select({ sourceWorkspaceId: workspaceShares.sourceWorkspaceId })
        .from(workspaceShares)
        .where(eq(workspaceShares.workspaceId, input.topicId));
      if (attached.length === 0) return [];
      const ids = attached.map((row) => row.sourceWorkspaceId);
      // The join is what makes the access predicate resolvable: it refers to
      // the workspaces row that owns each document.
      const rows = await db
        .select({ document: documents })
        .from(documents)
        .innerJoin(workspaces, eq(workspaces.id, documents.workspaceId))
        .where(
          and(
            inArray(documents.workspaceId, ids),
            sql`${documents.deletedAt} IS NULL`,
            workspaceAccessPredicate(ctx.user!.id),
          ),
        );
      return rows.map((row) => toDocumentDTO(row.document));
    }),

  /** Source workspace ids this topic uses (used by retrieval). */
  forTopic: protectedProcedure
    .input(z.object({ topicId: z.string().uuid() }))
    .query(async ({ ctx, input }): Promise<string[]> => {
      await assertSharingEnabled();
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'reader');
      const rows = await db
        .select({ sourceWorkspaceId: workspaceShares.sourceWorkspaceId })
        .from(workspaceShares)
        .where(eq(workspaceShares.workspaceId, input.topicId));
      return rows.map((row) => row.sourceWorkspaceId);
    }),
});
