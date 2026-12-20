import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type {
  TopicKind,
  TopicSearchResult,
  WorkspaceArchive,
  WorkspaceDTO,
  WorkspaceMetadata,
} from '@nexus/contracts';
import {
  capabilitiesForKind,
  createWorkspaceInputSchema,
  setWorkspaceKindInputSchema,
  topicSearchInputSchema,
  updateWorkspaceInputSchema,
  workspaceArchiveSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { documents, workspaces } from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import {
  exportWorkspaceArchive,
  importWorkspaceArchive,
} from './archive.service.js';
import { ApiError } from '../../platform/errors.js';
import { assertWorkspaceAccessTrpc } from './access.trpc.js';
import { ensureOwnerMembership } from './member.service.js';
import { storage } from '../../platform/storage/index.js';

const importWorkspaceInputSchema = z.object({
  archive: workspaceArchiveSchema,
});

interface WorkspaceRow {
  id: string;
  name: string;
  description: string | null;
  kind?: string | null;
  metadata: WorkspaceMetadata | null;
  created_at: Date;
  document_count: number;
  role?: 'owner' | 'editor' | 'reader';
}

function toWorkspaceDTO(row: WorkspaceRow): WorkspaceDTO {
  const kind = (row.kind ?? 'general') as TopicKind;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    kind,
    // Derived here rather than trusted from the client.
    capabilities: capabilitiesForKind(kind),
    documentCount: Number(row.document_count),
    createdAt: new Date(row.created_at).toISOString(),
    metadata: row.metadata ?? null,
    role: row.role,
  };
}

export const workspaceRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }): Promise<WorkspaceDTO[]> => {
    const result = await db.execute(
      sql`
        SELECT w.id, w.name, w.description, w.kind, w.metadata, w.created_at,
               (SELECT COUNT(*)::int FROM documents d
                WHERE d.workspace_id = w.id
                  AND d.status <> 'deleted') AS document_count,
               CASE WHEN w.user_id = ${ctx.user.id} THEN 'owner'
                    ELSE (SELECT m.role FROM workspace_members m
                          WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id})
               END AS role
        FROM workspaces w
        WHERE (w.user_id = ${ctx.user.id} OR EXISTS (
          SELECT 1 FROM workspace_members m
          WHERE m.workspace_id = w.id AND m.user_id = ${ctx.user.id}
        ))
        ORDER BY w.created_at DESC
      `,
    );
    const rows = (result as unknown as { rows: WorkspaceRow[] }).rows;
    return rows.map(toWorkspaceDTO);
  }),

  /**
   * Change what a topic is. Owner-only: switching a language topic to
   * technology hides vocabulary/dictation/CEFR (the data stays, the features
   * stop being offered), which is a product decision, not a tidy-up.
   */
  setKind: protectedProcedure
    .input(setWorkspaceKindInputSchema)
    .mutation(async ({ ctx, input }): Promise<WorkspaceDTO> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'owner');
      const [updated] = await db
        .update(workspaces)
        .set({ kind: input.kind })
        .where(eq(workspaces.id, input.workspaceId))
        .returning();
      if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      return toWorkspaceDTO({
        id: updated.id,
        name: updated.name,
        description: updated.description,
        kind: updated.kind,
        metadata: updated.metadata ?? null,
        created_at: updated.createdAt,
        document_count: 0,
        role: 'owner',
      });
    }),

  create: protectedProcedure
    .input(createWorkspaceInputSchema)
    .mutation(async ({ ctx, input }): Promise<WorkspaceDTO> => {
      const [created] = await db
        .insert(workspaces)
        .values({
          userId: ctx.user.id,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          kind: input.kind,
        })
        .returning();
      if (!created) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      }
      await ensureOwnerMembership(created.id, ctx.user.id);
      return toWorkspaceDTO({
        id: created.id,
        name: created.name,
        description: created.description,
        kind: created.kind,
        metadata: created.metadata ?? null,
        created_at: created.createdAt,
        document_count: 0,
        role: 'owner',
      });
    }),

  update: protectedProcedure
    .input(updateWorkspaceInputSchema)
    .mutation(async ({ ctx, input }): Promise<WorkspaceDTO> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'owner');
      const [workspace] = await db
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, input.workspaceId))
        .limit(1);
      if (!workspace) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Workspace not found',
        });
      }

      const [updated] = await db
        .update(workspaces)
        .set({
          name: input.name ? input.name.trim() : workspace.name,
          description:
            input.description !== undefined
              ? input.description.trim() || null
              : workspace.description,
        })
        .where(eq(workspaces.id, workspace.id))
        .returning();
      if (!updated) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      }

      const [docCount] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(documents)
        .where(eq(documents.workspaceId, updated.id));
      if (!docCount) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      }
      return toWorkspaceDTO({
        id: updated.id,
        name: updated.name,
        description: updated.description,
        metadata: updated.metadata ?? null,
        created_at: updated.createdAt,
        document_count: Number(docCount.count),
        role: 'owner',
      });
    }),

  /**
   * Search this topic: a term in its sources and in its conversations.
   *
   * Substring match rather than full-text: chunk vectors are indexed per
   * document language, so one tsquery misses part of a mixed-language topic,
   * and a topic's corpus is small enough that ILIKE is honest and instant.
   */
  search: protectedProcedure
    .input(topicSearchInputSchema)
    .query(async ({ ctx, input }): Promise<TopicSearchResult> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'reader');
      const pattern = `%${input.query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

      const chunkRows = (
        (await db.execute(sql`
          SELECT c.id AS chunk_id, c.document_id, d.title,
                 (c.metadata->>'page')::int AS page, c.content
          FROM chunks c
          JOIN documents d ON d.id = c.document_id
          WHERE d.workspace_id = ${input.workspaceId}
            AND d.status = 'ready'
            AND (c.content ILIKE ${pattern} OR d.title ILIKE ${pattern})
          ORDER BY d.updated_at DESC
          LIMIT 8
        `)) as unknown as {
          rows: Array<{
            chunk_id: string;
            document_id: string;
            title: string;
            page: number | null;
            content: string;
          }>;
        }
      ).rows;

      const messageRows = (
        (await db.execute(sql`
          SELECT m.conversation_id, c.title, m.content, m.created_at
          FROM messages m
          JOIN conversations c ON c.id = m.conversation_id
          WHERE c.workspace_id = ${input.workspaceId}
            AND c.archived_at IS NULL
            AND (m.content ILIKE ${pattern} OR c.title ILIKE ${pattern})
          ORDER BY m.created_at DESC
          LIMIT 40
        `)) as unknown as {
          rows: Array<{
            conversation_id: string;
            title: string;
            content: string;
          }>;
        }
      ).rows;

      const chats: TopicSearchResult['chats'] = [];
      const seen = new Set<string>();
      for (const row of messageRows) {
        if (seen.has(row.conversation_id)) continue;
        seen.add(row.conversation_id);
        chats.push({
          conversationId: row.conversation_id,
          title: row.title,
          snippet: snippetAround(row.content, input.query),
        });
        if (chats.length >= 8) break;
      }

      return {
        sources: chunkRows.map((row) => ({
          documentId: row.document_id,
          chunkId: row.chunk_id,
          title: row.title,
          page: row.page == null ? null : Number(row.page),
          snippet: snippetAround(row.content, input.query),
        })),
        chats,
      };
    }),

  delete: protectedProcedure
    .input(workspaceIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'owner');
      const [deleted] = await db
        .delete(workspaces)
        .where(eq(workspaces.id, input.workspaceId))
        .returning({ id: workspaces.id });
      if (!deleted) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Workspace not found',
        });
      }

      // Remove the workspace's uploaded files (the DB rows cascade, but the
      // stored objects do not).
      await storage.deletePrefix(deleted.id).catch(() => undefined);
      return { deleted: true };
    }),

  /**
   * Full workspace backup: metadata, uploaded file contents (base64) and
   * the complete chat history. Restore with `import`.
   */
  export: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<WorkspaceArchive> => {
      return exportWorkspaceArchive(ctx.user.id, input.workspaceId).catch(
        (err: unknown) => {
          if (err instanceof ApiError) {
            throw new TRPCError({
              code: err.status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
              message: err.message,
            });
          }
          throw err;
        },
      );
    }),

  /**
   * Restore an exported workspace (documents are re-indexed). Kept for API
   * clients; the UI uses the streaming `/api/workspace/import` endpoint so
   * large archives are not limited by the JSON body cap.
   */
  import: protectedProcedure
    .input(importWorkspaceInputSchema)
    .mutation(async ({ ctx, input }): Promise<WorkspaceDTO> => {
      try {
        return await importWorkspaceArchive(ctx.user.id, input.archive);
      } catch (err) {
        if (err instanceof Error) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
        }
        throw err;
      }
    }),
});

/**
 * A short window of text around the first match, so a result reads as the line
 * the term appears in rather than the start of a long chunk.
 */
function snippetAround(content: string, query: string): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  const index = flat.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) return flat.slice(0, 160);
  const start = Math.max(0, index - 60);
  const end = Math.min(flat.length, index + query.length + 100);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
