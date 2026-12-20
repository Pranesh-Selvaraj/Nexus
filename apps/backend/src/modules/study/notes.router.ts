import { TRPCError } from '@trpc/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';

import {
  allNotesInputSchema,
  type HighlightDTO,
  type NoteDTO,
  type NoteWithWorkspace,
} from '@nexus/contracts';
import {
  createHighlightInputSchema,
  createNoteInputSchema,
  highlightIdSchema,
  noteIdSchema,
  updateHighlightInputSchema,
  updateNoteInputSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import { runAutomations } from '../automations/automation.service.js';
import {
  chunks,
  conversations,
  documents,
  highlights,
  messages,
  notes,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { commentCounts } from '../collaboration/comment.service.js';

async function assertWorkspaceOwnership(
  userId: string,
  workspaceId: string,
  minRole: 'reader' | 'editor' | 'owner' = 'reader',
): Promise<void> {
  await assertWorkspaceAccessTrpc(userId, workspaceId, minRole);
}

function toNoteDTO(
  row: typeof notes.$inferSelect,
  counts: Record<string, number> = {},
): NoteDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    contentMd: row.contentMd,
    tags: row.tags ?? [],
    commentCount: counts[row.id] ?? 0,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function toHighlightDTO(
  row: typeof highlights.$inferSelect,
  counts: Record<string, number> = {},
  source?: { documentTitle: string | null; page: number | null },
): HighlightDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    documentId: row.documentId,
    messageId: row.messageId,
    quotedText: row.quotedText,
    note: row.note,
    color: row.color,
    tags: row.tags ?? [],
    commentCount: counts[row.id] ?? 0,
    documentTitle: source?.documentTitle ?? null,
    page: source?.page ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

/** Confirms an optional highlight target belongs to the workspace. */
async function assertTargetsInWorkspace(input: {
  workspaceId: string;
  documentId?: string;
  messageId?: string;
  chunkId?: string;
}): Promise<void> {
  if (input.documentId) {
    const [doc] = await db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.id, input.documentId),
          eq(documents.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);
    if (!doc) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Document not found in this workspace',
      });
    }
  }
  if (input.messageId) {
    const [message] = await db
      .select({ id: messages.id })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(
        and(
          eq(messages.id, input.messageId),
          eq(conversations.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);
    if (!message) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Message not found in this workspace',
      });
    }
  }
  if (input.chunkId) {
    const [chunk] = await db
      .select({ id: chunks.id })
      .from(chunks)
      .innerJoin(documents, eq(documents.id, chunks.documentId))
      .where(
        and(
          eq(chunks.id, input.chunkId),
          eq(documents.workspaceId, input.workspaceId),
        ),
      )
      .limit(1);
    if (!chunk) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Chunk not found in this workspace',
      });
    }
  }
}

export const notesRouter = t.router({
  notes: t.router({
    /**
     * Every note the caller can read, across topics (issue #136). Ownership is
     * enforced by the workspace join, not by filtering client-side, and the
     * search runs in SQL so a large library does not ship to the browser.
     */
    all: protectedProcedure
      .input(allNotesInputSchema)
      .query(async ({ ctx, input }): Promise<NoteWithWorkspace[]> => {
        const filters = [workspaceAccessPredicate(ctx.user.id)];
        if (input.workspaceId) {
          filters.push(eq(notes.workspaceId, input.workspaceId));
        }
        if (input.query) {
          // `%` and `_` are wildcards in LIKE; escape them so a search for
          // "100%" stays a search for the literal text.
          const term = `%${input.query.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
          filters.push(
            or(ilike(notes.title, term), ilike(notes.contentMd, term))!,
          );
        }
        const rows = await db
          .select({
            note: notes,
            workspaceName: workspaces.name,
          })
          .from(notes)
          .innerJoin(workspaces, eq(workspaces.id, notes.workspaceId))
          .where(and(...filters))
          .orderBy(desc(notes.updatedAt))
          .limit(input.limit);
        const counts = await commentCounts(
          undefined,
          'note',
          rows.map((row) => row.note.id),
        );
        return rows.map((row) => ({
          ...toNoteDTO(row.note, counts),
          workspaceName: row.workspaceName,
        }));
      }),

    list: protectedProcedure
      .input(workspaceIdSchema)
      .query(async ({ ctx, input }): Promise<NoteDTO[]> => {
        await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
        const rows = await db
          .select()
          .from(notes)
          .where(eq(notes.workspaceId, input.workspaceId))
          .orderBy(desc(notes.updatedAt))
          .limit(500);
        // One grouped query for the badges instead of a request per note.
        const counts = await commentCounts(
          input.workspaceId,
          'note',
          rows.map((row) => row.id),
        );
        return rows.map((row) => toNoteDTO(row, counts));
      }),

    create: protectedProcedure
      .input(createNoteInputSchema)
      .mutation(async ({ ctx, input }): Promise<NoteDTO> => {
        await assertWorkspaceOwnership(
          ctx.user.id,
          input.workspaceId,
          'editor',
        );
        const [created] = await db
          .insert(notes)
          .values({
            workspaceId: input.workspaceId,
            title: input.title,
            contentMd: input.contentMd,
            tags: input.tags,
          })
          .returning();
        if (!created) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        // Automation trigger (#139); failures are logged inside the runner.
        void runAutomations({
          trigger: 'note.created',
          workspaceId: created.workspaceId,
          userId: ctx.user.id,
          data: { noteId: created.id, title: created.title },
        }).catch(() => undefined);
        return toNoteDTO(created);
      }),

    update: protectedProcedure
      .input(updateNoteInputSchema)
      .mutation(async ({ ctx, input }): Promise<NoteDTO> => {
        const [row] = await db
          .select()
          .from(notes)
          .innerJoin(workspaces, eq(workspaces.id, notes.workspaceId))
          .where(
            and(
              eq(notes.id, input.noteId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Note not found' });
        }
        await assertWorkspaceOwnership(
          ctx.user.id,
          row.workspaces.id,
          'editor',
        );
        const [updated] = await db
          .update(notes)
          .set({
            title: input.title ?? row.notes.title,
            contentMd: input.contentMd ?? row.notes.contentMd,
            tags: input.tags ?? row.notes.tags,
            updatedAt: new Date(),
          })
          .where(eq(notes.id, input.noteId))
          .returning();
        if (!updated) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        return toNoteDTO(updated);
      }),

    delete: protectedProcedure
      .input(noteIdSchema)
      .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
        const [row] = await db
          .select({ id: notes.id, workspaceId: notes.workspaceId })
          .from(notes)
          .innerJoin(workspaces, eq(workspaces.id, notes.workspaceId))
          .where(
            and(
              eq(notes.id, input.noteId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Note not found' });
        }
        await assertWorkspaceOwnership(ctx.user.id, row.workspaceId, 'editor');
        await db.delete(notes).where(eq(notes.id, row.id));
        return { deleted: true };
      }),
  }),

  highlights: t.router({
    list: protectedProcedure
      .input(
        workspaceIdSchema.extend({
          documentId: workspaceIdSchema.shape.workspaceId.optional(),
        }),
      )
      .query(async ({ ctx, input }): Promise<HighlightDTO[]> => {
        await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
        const conditions = [eq(highlights.workspaceId, input.workspaceId)];
        if (input.documentId) {
          conditions.push(eq(highlights.documentId, input.documentId));
        }
        // The source title and page travel with the highlight so Notes can say
        // where a passage came from and jump back to it.
        const rows = await db
          .select({
            highlight: highlights,
            documentTitle: documents.title,
            page: sql<number | null>`(${chunks.metadata}->>'page')::int`,
          })
          .from(highlights)
          .leftJoin(documents, eq(documents.id, highlights.documentId))
          .leftJoin(chunks, eq(chunks.id, highlights.chunkId))
          .where(and(...conditions))
          .orderBy(desc(highlights.createdAt))
          .limit(500);
        const counts = await commentCounts(
          input.workspaceId,
          'highlight',
          rows.map((row) => row.highlight.id),
        );
        return rows.map((row) =>
          toHighlightDTO(row.highlight, counts, {
            documentTitle: row.documentTitle ?? null,
            page: row.page == null ? null : Number(row.page),
          }),
        );
      }),

    create: protectedProcedure
      .input(createHighlightInputSchema)
      .mutation(async ({ ctx, input }): Promise<HighlightDTO> => {
        await assertWorkspaceOwnership(
          ctx.user.id,
          input.workspaceId,
          'editor',
        );
        await assertTargetsInWorkspace(input);
        const [created] = await db
          .insert(highlights)
          .values({
            workspaceId: input.workspaceId,
            documentId: input.documentId ?? null,
            messageId: input.messageId ?? null,
            chunkId: input.chunkId ?? null,
            quotedText: input.quotedText,
            note: input.note ?? null,
            color: input.color ?? 'yellow',
            tags: input.tags,
          })
          .returning();
        if (!created) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        return toHighlightDTO(created);
      }),

    update: protectedProcedure
      .input(updateHighlightInputSchema)
      .mutation(async ({ ctx, input }): Promise<HighlightDTO> => {
        const [row] = await db
          .select()
          .from(highlights)
          .innerJoin(workspaces, eq(workspaces.id, highlights.workspaceId))
          .where(
            and(
              eq(highlights.id, input.highlightId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Highlight not found',
          });
        }
        const [updated] = await db
          .update(highlights)
          .set({
            note: input.note ?? row.highlights.note,
            color: input.color ?? row.highlights.color,
            tags: input.tags ?? row.highlights.tags,
          })
          .where(eq(highlights.id, input.highlightId))
          .returning();
        if (!updated) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        }
        return toHighlightDTO(updated);
      }),

    delete: protectedProcedure
      .input(highlightIdSchema)
      .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
        const [row] = await db
          .select({ id: highlights.id })
          .from(highlights)
          .innerJoin(workspaces, eq(workspaces.id, highlights.workspaceId))
          .where(
            and(
              eq(highlights.id, input.highlightId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!row) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Highlight not found',
          });
        }
        await db.delete(highlights).where(eq(highlights.id, row.id));
        return { deleted: true };
      }),
  }),
});
