import { sql } from 'drizzle-orm';

import type { GlobalSearchResult } from '@nexus/contracts';

import { globalSearchInputSchema } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { snippetAround } from './snippet.js';

/**
 * Search everywhere the caller can read.
 *
 * The palette already lists topics and conversations from the client's own
 * cache; this endpoint answers the part that needs the corpus: a phrase inside
 * a source passage or a note, across every workspace the account owns or was
 * invited to. Substring match (ILIKE) for the same reason topic search uses
 * it: chunks carry per-document language configs, so one tsquery misses half
 * of a mixed-language corpus, and the result is capped at a handful either way.
 */
export const searchRouter = t.router({
  global: protectedProcedure
    .input(globalSearchInputSchema)
    .query(async ({ ctx, input }): Promise<GlobalSearchResult> => {
      const userId = ctx.user!.id;
      const pattern = `%${input.query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

      // One definition of "readable": owned or a member. Kept as a predicate
      // rather than a list so the query never materialises every id.
      const accessible = sql`(
        w.user_id = ${userId}
        OR EXISTS (
          SELECT 1 FROM workspace_members m
          WHERE m.workspace_id = w.id AND m.user_id = ${userId}
        )
      )`;

      const sourceRows = (
        (await db.execute(sql`
          SELECT d.workspace_id, w.name AS workspace_name, d.id AS document_id,
                 c.id AS chunk_id, d.title, (c.metadata->>'page')::int AS page,
                 c.content
          FROM chunks c
          JOIN documents d ON d.id = c.document_id
          JOIN workspaces w ON w.id = d.workspace_id
          WHERE d.status = 'ready'
            AND ${accessible}
            AND (c.content ILIKE ${pattern} OR d.title ILIKE ${pattern})
          ORDER BY d.updated_at DESC
          LIMIT 6
        `)) as unknown as {
          rows: Array<{
            workspace_id: string;
            workspace_name: string;
            document_id: string;
            chunk_id: string;
            title: string;
            page: number | null;
            content: string;
          }>;
        }
      ).rows;

      const noteRows = (
        (await db.execute(sql`
          SELECT n.workspace_id, w.name AS workspace_name, n.id AS note_id,
                 n.title, n.content_md
          FROM notes n
          JOIN workspaces w ON w.id = n.workspace_id
          WHERE ${accessible}
            AND (n.title ILIKE ${pattern} OR n.content_md ILIKE ${pattern})
          ORDER BY n.updated_at DESC
          LIMIT 6
        `)) as unknown as {
          rows: Array<{
            workspace_id: string;
            workspace_name: string;
            note_id: string;
            title: string;
            content_md: string;
          }>;
        }
      ).rows;

      return {
        sources: sourceRows.map((row) => ({
          workspaceId: row.workspace_id,
          workspaceName: row.workspace_name,
          documentId: row.document_id,
          chunkId: row.chunk_id,
          title: row.title,
          page: row.page == null ? null : Number(row.page),
          snippet: snippetAround(row.content, input.query),
        })),
        notes: noteRows.map((row) => ({
          workspaceId: row.workspace_id,
          workspaceName: row.workspace_name,
          noteId: row.note_id,
          title: row.title,
          snippet: snippetAround(row.content_md, input.query),
        })),
      };
    }),
});
