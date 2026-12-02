import { TRPCError } from '@trpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { CollectionDTO } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  documents,
  workspaceCollections,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { toDocumentDTO } from '../../shared/dto.js';

function toCollection(row: {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  documentCount: number;
}): CollectionDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    documentCount: Number(row.documentCount),
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

// Plain SQL naming both sides: inside a select on `workspaces`, drizzle renders
// the interpolated columns unqualified, so a correlated subquery would compare
// `documents.workspace_id` with `documents.id` and always count zero.
const documentCount = sql<number>`(
  SELECT COUNT(*)::int
  FROM documents d
  WHERE d.workspace_id = workspaces.id
    AND d.deleted_at IS NULL
)`;

/**
 * Shared source collections.
 *
 * A collection *is* a workspace with `is_collection = true`: it reuses
 * memberships, roles, uploads and chunking, so a shared library has exactly the
 * permissions of a topic. Attaching one to a topic grants that topic's
 * retrieval access to the collection's chunks — nothing is copied, and detaching
 * removes the access again.
 */
export const collectionRouter = t.router({
  /** Collections the caller can read, plus whether each is on this topic. */
  list: protectedProcedure
    .input(z.object({ topicId: z.string().uuid().optional() }))
    .query(async ({ ctx, input }): Promise<CollectionDTO[]> => {
      const rows = await db
        .select({
          id: workspaces.id,
          name: workspaces.name,
          description: workspaces.description,
          createdAt: workspaces.createdAt,
          documentCount,
        })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.isCollection, true),
            workspaceAccessPredicate(ctx.user!.id),
          ),
        )
        .orderBy(workspaces.name);
      const collections = rows.map(toCollection);
      if (!input.topicId) return collections;

      // Mark which are already attached so the UI can offer attach/detach.
      const attached = await db
        .select({ collectionId: workspaceCollections.collectionId })
        .from(workspaceCollections)
        .where(eq(workspaceCollections.workspaceId, input.topicId));
      const attachedIds = new Set(attached.map((row) => row.collectionId));
      return collections.map((collection) => ({
        ...collection,
        attached: attachedIds.has(collection.id),
      }));
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<CollectionDTO> => {
      const [row] = await db
        .insert(workspaces)
        .values({
          userId: ctx.user!.id,
          name: input.name,
          description: input.description ?? null,
          isCollection: true,
        })
        .returning({
          id: workspaces.id,
          name: workspaces.name,
          description: workspaces.description,
          createdAt: workspaces.createdAt,
        });
      if (!row) throw new Error('Could not create the collection');
      return toCollection({ ...row, documentCount: 0 });
    }),

  /** Rename or re-describe a collection (its editors may). */
  update: protectedProcedure
    .input(
      z.object({
        collectionId: z.string().uuid(),
        name: z.string().trim().min(1).max(120).optional(),
        description: z.string().trim().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<CollectionDTO> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.collectionId,
        'editor',
      );
      const [row] = await db
        .update(workspaces)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
        })
        .where(
          and(
            eq(workspaces.id, input.collectionId),
            eq(workspaces.isCollection, true),
          ),
        )
        .returning({
          id: workspaces.id,
          name: workspaces.name,
          description: workspaces.description,
          createdAt: workspaces.createdAt,
        });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Collection not found',
        });
      }
      return toCollection({ ...row, documentCount: 0 });
    }),

  /**
   * Delete a collection. Its sources go with it and the attachment rows cascade;
   * topics that included it keep working, minus those sources.
   */
  remove: protectedProcedure
    .input(z.object({ collectionId: z.string().uuid() }))
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      await assertWorkspaceAccessTrpc(
        ctx.user!.id,
        input.collectionId,
        'owner',
      );
      const [row] = await db
        .delete(workspaces)
        .where(
          and(
            eq(workspaces.id, input.collectionId),
            eq(workspaces.isCollection, true),
          ),
        )
        .returning({ id: workspaces.id });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Collection not found',
        });
      }
      return { deleted: true };
    }),

  /** Attach a readable collection to a topic the caller can edit. */
  attach: protectedProcedure
    .input(
      z.object({
        topicId: z.string().uuid(),
        collectionId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ attached: boolean }> => {
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'editor');
      // Read access to the collection is enough: attaching shares *its*
      // sources with the topic, it does not grant write access.
      const [collection] = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, input.collectionId),
            eq(workspaces.isCollection, true),
            workspaceAccessPredicate(ctx.user!.id),
          ),
        )
        .limit(1);
      if (!collection) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Collection not found',
        });
      }
      await db
        .insert(workspaceCollections)
        .values({
          workspaceId: input.topicId,
          collectionId: input.collectionId,
        })
        .onConflictDoNothing();
      return { attached: true };
    }),

  detach: protectedProcedure
    .input(
      z.object({
        topicId: z.string().uuid(),
        collectionId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ detached: boolean }> => {
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'editor');
      await db
        .delete(workspaceCollections)
        .where(
          and(
            eq(workspaceCollections.workspaceId, input.topicId),
            eq(workspaceCollections.collectionId, input.collectionId),
          ),
        );
      return { detached: true };
    }),

  /** Documents of the collections attached to a topic, read-only in that topic. */
  documents: protectedProcedure
    .input(z.object({ topicId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'reader');
      const attached = await db
        .select({ collectionId: workspaceCollections.collectionId })
        .from(workspaceCollections)
        .where(eq(workspaceCollections.workspaceId, input.topicId));
      if (attached.length === 0) return [];
      const ids = attached.map((row) => row.collectionId);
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

  /** Collection ids attached to a topic (used by retrieval). */
  forTopic: protectedProcedure
    .input(z.object({ topicId: z.string().uuid() }))
    .query(async ({ ctx, input }): Promise<string[]> => {
      await assertWorkspaceAccessTrpc(ctx.user!.id, input.topicId, 'reader');
      const rows = await db
        .select({ collectionId: workspaceCollections.collectionId })
        .from(workspaceCollections)
        .where(eq(workspaceCollections.workspaceId, input.topicId));
      return rows.map((row) => row.collectionId);
    }),
});
