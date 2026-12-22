import { performance } from 'node:perf_hooks';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { observable } from '@trpc/server/observable';
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

import {
  isImageFileType,
  followUpsInputSchema,
  type FollowUpsResult,
  type ChatEvent,
  type ConversationDTO,
  type PersonaDTO,
  type RetrievalDebug,
  type MessageSearchHit,
  type TagCount,
  type Source,
} from '@nexus/contracts';
import {
  chatFeedbackInputSchema,
  chatStreamInputSchema,
  normalizeTags,
  selectAnswerInputSchema,
  tagsInputSchema,
  conversationIdSchema,
  conversationSettingsInputSchema,
  compareAnswersInputSchema,
  CHAT_COMPARE_MAX_MODELS,
  type CompareAnswersResult,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  readableSourceWorkspaceIds,
  workspaceAccessPredicate,
  workspaceEditPredicate,
} from '../workspaces/access.service.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { compareAnswers } from './compare.service.js';
import {
  conversations,
  documents,
  messages,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { generateConversationTitle, streamAnswer } from './llm.service.js';
import { generateFollowUps } from './follow-ups.service.js';
import { discoverModelOptions, reasoningEffortFor } from './models.service.js';
import type { ChatHistoryItem } from './llm.service.js';
import { PERSONAS } from './personas.js';
import { assignCitationNumbers } from './citations.js';
import {
  activeVersion,
  appendVersion,
  selectVersion,
  type AnswerHistory,
} from './answer-history.js';
import { retrieveForChat, validateCitations } from '../retrieval/service.js';
import {
  consumeModelBudgetTrpc,
  tryConsumeModelBudget,
} from '../usage/budget.service.js';
import { chatTtft, chatTokens } from '../../platform/observability/metrics.js';
import { getSetting, getSettingNumber } from '../settings/settings.service.js';
import {
  assertAnalyzableImage,
  toDataUrl,
  visionAvailable,
} from '../ingestion/vision.service.js';
import { mimeForFormat } from '../ingestion/magic.js';
import { storage } from '../../platform/storage/index.js';
import { friendlyErrorMessage } from '../../platform/errors.js';

function toConversationDTO(row: {
  id: string;
  workspaceId: string;
  title: string;
  model: string | null;
  reasoningEffort: string | null;
  grounded: boolean;
  tags?: string[] | null;
  archivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  message_count: number;
}) {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    messageCount: Number(row.message_count),
    model: row.model ?? null,
    reasoningEffort: row.reasoningEffort ?? null,
    grounded: row.grounded,
    tags: row.tags ?? [],
    archived: row.archivedAt != null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/**
 * Ensures the conversation exists and belongs to the authenticated user
 * (mirrors assertWorkspaceOwnership in document.router.ts). Joins through
 * workspaces so ownership is derived from the workspace, not duplicated on
 * the conversation row.
 */
async function assertConversationOwnership(
  userId: string,
  conversationId: string,
  minRole: 'reader' | 'editor' | 'owner' = 'reader',
): Promise<void> {
  const [row] = await db
    .select({ id: conversations.id, workspaceId: conversations.workspaceId })
    .from(conversations)
    .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
    .where(
      and(
        eq(conversations.id, conversationId),
        workspaceAccessPredicate(userId),
      ),
    )
    .limit(1);
  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Conversation not found',
    });
  }
  await assertWorkspaceAccessTrpc(userId, row.workspaceId, minRole);
}

interface AttachedImage {
  documentId: string;
  title: string;
  dataUrl: string;
}

/**
 * Load the image documents attached to a turn: ownership (through the
 * workspace), readiness, image format, size cap and MIME allowlist are all
 * enforced here, then each image is encoded as a data URL for the provider.
 * The bytes never touch the client.
 */
async function loadAttachedImages(
  workspaceId: string,
  ids: string[],
): Promise<AttachedImage[]> {
  const unique = [...new Set(ids)].filter(Boolean).slice(0, 4);
  if (unique.length === 0) return [];
  if (!(await visionAvailable())) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message:
        'Vision is not configured. Enable vision and set a vision-capable model in Settings before attaching images.',
    });
  }

  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      filePath: documents.filePath,
      fileType: documents.fileType,
      status: documents.status,
    })
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, workspaceId),
        inArray(documents.id, unique),
      ),
    );
  if (rows.length !== unique.length) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Attached image not found in this workspace',
    });
  }

  const maxImageMb = await getSettingNumber('vision.maxImageMb');
  const images: AttachedImage[] = [];
  for (const row of rows) {
    if (!isImageFileType(row.fileType) || row.status !== 'ready') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: `"${row.title}" is not a ready image`,
      });
    }
    const mime = mimeForFormat(row.fileType);
    const buffer = await storage.get(row.filePath).catch(() => null);
    if (!buffer) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `The stored file for "${row.title}" is missing`,
      });
    }
    try {
      assertAnalyzableImage(buffer, mime, maxImageMb);
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error ? error.message : 'Invalid image',
      });
    }
    images.push({
      documentId: row.id,
      title: row.title,
      dataUrl: toDataUrl(buffer, mime),
    });
  }
  return images;
}

export const chatRouter = t.router({
  /** Tutor personas for the composer, with the stored default marked. */
  personas: protectedProcedure.query(async (): Promise<PersonaDTO[]> => {
    const selected = await getSetting('chat.persona');
    return PERSONAS.map((persona) => ({
      id: persona.id,
      label: persona.label,
      description: persona.description,
      isDefault: persona.id === selected,
    }));
  }),

  /** Conversations for a workspace, most recently active first. */
  listByWorkspace: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }) => {
      const [workspace] = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, input.workspaceId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!workspace) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Workspace not found',
        });
      }

      const result = await db
        .select({
          id: conversations.id,
          workspaceId: conversations.workspaceId,
          title: conversations.title,
          model: conversations.model,
          reasoningEffort: conversations.reasoningEffort,
          grounded: conversations.grounded,
          tags: conversations.tags,
          archivedAt: conversations.archivedAt,
          createdAt: conversations.createdAt,
          updatedAt: conversations.updatedAt,
          message_count: sql<number>`(
            SELECT COUNT(*)::int FROM messages m
            WHERE m.conversation_id = conversations.id
          )`,
        })
        .from(conversations)
        .where(eq(conversations.workspaceId, input.workspaceId))
        .orderBy(desc(conversations.updatedAt));
      return result.map(toConversationDTO);
    }),

  /**
   * Recent conversations across every topic the caller can read (#158).
   *
   * The rail lists chats under the topics instead of making you open a topic to
   * find the conversation you were in. Access is the same predicate the topic
   * list uses, so the list can never leak a conversation from a workspace the
   * caller is not a member of.
   */
  recent: protectedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select({
        id: conversations.id,
        workspaceId: conversations.workspaceId,
        workspaceName: workspaces.name,
        title: conversations.title,
        grounded: conversations.grounded,
        tags: conversations.tags,
        updatedAt: conversations.updatedAt,
        message_count: sql<number>`(
          SELECT COUNT(*)::int FROM messages m
          WHERE m.conversation_id = conversations.id
        )`,
      })
      .from(conversations)
      .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
      .where(
        and(
          workspaceAccessPredicate(ctx.user.id),
          isNull(conversations.archivedAt),
        ),
      )
      .orderBy(desc(conversations.updatedAt))
      .limit(20);
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspaceId,
      workspaceName: row.workspaceName,
      title: row.title,
      grounded: row.grounded,
      tags: row.tags ?? [],
      messageCount: Number(row.message_count),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }),

  /**
   * A one-glance preview of a conversation, for the rail's hover card.
   *
   * The last answer is the most informative thing about a chat you have not
   * opened in a while, so it is included — trimmed, because this is a preview.
   */
  preview: protectedProcedure.input(conversationIdSchema).query(
    async ({
      ctx,
      input,
    }): Promise<{
      id: string;
      title: string;
      workspaceId: string;
      workspaceName: string;
      messageCount: number;
      updatedAt: string;
      lastAnswer: string | null;
    }> => {
      await assertConversationOwnership(ctx.user.id, input.conversationId);
      const [row] = await db
        .select({
          id: conversations.id,
          title: conversations.title,
          workspaceId: conversations.workspaceId,
          workspaceName: workspaces.name,
          updatedAt: conversations.updatedAt,
          messageCount: sql<number>`(
              SELECT COUNT(*)::int FROM messages m
              WHERE m.conversation_id = conversations.id
            )`,
        })
        .from(conversations)
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(eq(conversations.id, input.conversationId))
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Conversation not found',
        });
      }
      const [last] = await db
        .select({ content: messages.content })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, input.conversationId),
            eq(messages.role, 'assistant'),
            eq(messages.kind, 'answer'),
          ),
        )
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(1);
      const answer = last?.content.replace(/\s+/g, ' ').trim() ?? '';
      return {
        id: row.id,
        title: row.title,
        workspaceId: row.workspaceId,
        workspaceName: row.workspaceName,
        messageCount: Number(row.messageCount),
        updatedAt: new Date(row.updatedAt).toISOString(),
        lastAnswer:
          answer === ''
            ? null
            : answer.length > 220
              ? `${answer.slice(0, 220)}…`
              : answer,
      };
    },
  ),

  /**
   * Search message bodies across every topic the caller can read (#82).
   *
   * The palette answers "where did I read that?" without opening topics one by
   * one. Access uses the same predicate as every other list, so a hit can never
   * come from a workspace the caller is not a member of. Ranking is full-text
   * relevance; the excerpt is produced by Postgres with the markup stripped, so
   * the client renders plain text.
   */
  search: protectedProcedure
    .input(z.object({ query: z.string().trim().min(2).max(200) }))
    .query(async ({ ctx, input }): Promise<MessageSearchHit[]> => {
      const result = await db.execute<{
        message_id: string;
        conversation_id: string;
        conversation_title: string;
        workspace_id: string;
        workspace_name: string;
        role: 'user' | 'assistant';
        snippet: string;
        created_at: Date;
      }>(sql`
        SELECT m.id AS message_id,
               m.conversation_id,
               c.title AS conversation_title,
               c.workspace_id,
               workspaces.name AS workspace_name,
               m.role,
               m.created_at,
               ts_headline(
                 'simple',
                 m.content,
                 websearch_to_tsquery('simple', ${input.query}),
                 'MaxWords=24, MinWords=10'
               ) AS snippet
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        JOIN workspaces ON workspaces.id = c.workspace_id
        WHERE ${workspaceAccessPredicate(ctx.user.id)}
          -- The generated content_fts column and its GIN index: the query and
          -- the column use the same 'simple' configuration, so this is an index
          -- scan rather than a scan-plus-to_tsvector over every message.
          AND m.content_fts @@ websearch_to_tsquery('simple', ${input.query})
        ORDER BY ts_rank(
                   m.content_fts,
                   websearch_to_tsquery('simple', ${input.query})
                 ) DESC,
                 m.created_at DESC
        LIMIT 20
      `);
      return (result.rows ?? []).map((row) => ({
        messageId: row.message_id,
        conversationId: row.conversation_id,
        conversationTitle: row.conversation_title,
        workspaceId: row.workspace_id,
        workspaceName: row.workspace_name,
        role: row.role,
        // ts_headline marks the match with <b>…</b>; the palette renders plain
        // text, so the markers are removed rather than trusted as HTML.
        snippet: row.snippet
          .replace(/<\/?b>/g, '')
          .replace(/\s+/g, ' ')
          .trim(),
        createdAt: new Date(row.created_at).toISOString(),
      }));
    }),

  /**
   * One conversation by id, with its topic. Used by `/conversations/:id` deep
   * links (ADR 0009): the client has the conversation id but not the topic,
   * and the access check stays server-side.
   */
  byId: protectedProcedure
    .input(conversationIdSchema)
    .query(async ({ ctx, input }): Promise<ConversationDTO> => {
      const [row] = await db
        .select({
          id: conversations.id,
          workspaceId: conversations.workspaceId,
          title: conversations.title,
          model: conversations.model,
          reasoningEffort: conversations.reasoningEffort,
          grounded: conversations.grounded,
          createdAt: conversations.createdAt,
          updatedAt: conversations.updatedAt,
          message_count: sql<number>`(
            SELECT COUNT(*)::int FROM messages m
            WHERE m.conversation_id = conversations.id
          )`,
        })
        .from(conversations)
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(
          and(
            eq(conversations.id, input.conversationId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Conversation not found',
        });
      }
      return toConversationDTO(row);
    }),

  /** Full message history of a conversation (oldest first). */
  /**
   * Suggest up to three follow-up questions under one finished answer.
   *
   * Generated on demand, never stored: the answer and the question before it
   * are the whole input, so a retry or a model switch cannot leave stale
   * suggestions in the transcript. Failures and disabled settings return an
   * empty list rather than an error.
   */
  followUps: protectedProcedure
    .input(followUpsInputSchema)
    .mutation(async ({ ctx, input }): Promise<FollowUpsResult> => {
      await assertConversationOwnership(ctx.user.id, input.conversationId);
      const rows = await db
        .select({
          id: messages.id,
          role: messages.role,
          kind: messages.kind,
          content: messages.content,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(eq(messages.conversationId, input.conversationId))
        .orderBy(asc(messages.createdAt), asc(messages.id));
      const answerIndex = rows.findIndex((row) => row.id === input.messageId);
      const answer = answerIndex === -1 ? null : rows[answerIndex];
      if (
        !answer ||
        answer.role !== 'assistant' ||
        answer.kind === 'error' ||
        answer.content.trim().length < 8
      ) {
        return { items: [] };
      }
      const question = [...rows.slice(0, answerIndex)]
        .reverse()
        .find((row) => row.role === 'user');
      if (!question) return { items: [] };
      // Follow-ups are optional model work: skip them rather than fail the
      // answer's UI when the daily model-call budget is spent.
      if ((await getSetting('chat.followUps')) !== 'true') return { items: [] };
      if (!(await tryConsumeModelBudget(ctx.user.id, 1))) return { items: [] };
      const items = await generateFollowUps({
        question: question.content,
        answer: answer.content,
      });
      return { items };
    }),

  messages: protectedProcedure
    .input(conversationIdSchema)
    .query(async ({ ctx, input }) => {
      await assertConversationOwnership(ctx.user.id, input.conversationId);
      const rows = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, input.conversationId))
        .orderBy(asc(messages.createdAt), asc(messages.id));
      return rows.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        role: m.role,
        kind: m.kind,
        content: m.content,
        sources: m.sources,
        attachments: m.attachments ?? null,
        usage: m.usage,
        feedback: m.feedback ?? null,
        feedbackComment: m.feedbackComment ?? null,
        retrievalDebug: m.retrievalDebug ?? null,
        ...(m.answerHistory && m.answerHistory.versions.length > 1
          ? {
              answerIndex: m.answerHistory.active + 1,
              answerCount: m.answerHistory.versions.length,
            }
          : {}),
        createdAt: new Date(m.createdAt).toISOString(),
      }));
    }),

  /**
   * Edit a question in place.
   *
   * Editing is a correction, not a fork: the conversation stays the same, the
   * question is rewritten, and every message that came after it is removed —
   * those turns were answers to a question that no longer exists. The client
   * then regenerates the answer for the edited question, so the user gets a new
   * reply in the same chat instead of a second conversation named "(edited)".
   */
  editMessage: protectedProcedure
    .input(
      z.object({
        messageId: z.string().uuid(),
        content: z.string().trim().min(1).max(8000),
      }),
    )
    .mutation(
      async ({
        ctx,
        input,
      }): Promise<{ conversationId: string; removed: number }> => {
        const [target] = await db
          .select({
            id: messages.id,
            role: messages.role,
            conversationId: messages.conversationId,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .innerJoin(
            conversations,
            eq(conversations.id, messages.conversationId),
          )
          .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
          .where(
            and(
              eq(messages.id, input.messageId),
              workspaceAccessPredicate(ctx.user.id),
            ),
          )
          .limit(1);
        if (!target) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Message not found',
          });
        }
        await assertConversationOwnership(
          ctx.user.id,
          target.conversationId,
          'editor',
        );
        if (target.role !== 'user') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Only a question can be edited',
          });
        }

        // "After" is the read order, not just the timestamp: two rows can share
        // a millisecond, and then the id has to break the tie. Written out as
        // two comparisons because a row comparison against bound parameters
        // deleted the edited row itself in testing.
        // Delete by ids read in the conversation's own order, not by a
        // timestamp boundary: Postgres keeps microseconds in `timestamptz` and
        // a JS Date keeps milliseconds, so `created_at > boundary` matched the
        // edited row itself and deleted it. Reading the ordered ids and slicing
        // after the target has no precision trap and matches what the UI shows.
        const ordered = await db
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.conversationId, target.conversationId))
          .orderBy(asc(messages.createdAt), asc(messages.id));
        const index = ordered.findIndex((row) => row.id === target.id);
        const stale = ordered.slice(index + 1).map((row) => row.id);
        const removed =
          stale.length > 0
            ? await db
                .delete(messages)
                .where(inArray(messages.id, stale))
                .returning({ id: messages.id })
            : [];

        await db
          .update(messages)
          .set({ content: input.content })
          .where(eq(messages.id, target.id));
        await db
          .update(conversations)
          .set({ updatedAt: new Date() })
          .where(eq(conversations.id, target.conversationId));

        return {
          conversationId: target.conversationId,
          removed: removed.length,
        };
      },
    ),

  /**
   * Thumbs up/down on an assistant answer. Feedback is stored per message
   * and is the seed for retrieval quality evaluation.
   */
  feedback: protectedProcedure
    .input(chatFeedbackInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ saved: boolean }> => {
      const [row] = await db
        .select({ id: messages.id, conversationId: messages.conversationId })
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(
          and(
            eq(messages.id, input.messageId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Message not found',
        });
      }
      await db
        .update(messages)
        .set({
          feedback: input.feedback,
          // A reason only makes sense for a 👎; clearing the vote clears it.
          feedbackComment:
            input.feedback === 'down' ? input.comment?.trim() || null : null,
        })
        .where(eq(messages.id, row.id));
      return { saved: true };
    }),

  /**
   * Replace a conversation's tags. Tags are free-form and personal in practice,
   * so they are normalised (trimmed, deduplicated case-insensitively, capped)
   * rather than validated against a registry that would need its own lifecycle.
   */
  setTags: protectedProcedure
    .input(tagsInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ tags: string[] }> => {
      await assertConversationOwnership(
        ctx.user.id,
        input.conversationId,
        'editor',
      );
      const tags = normalizeTags(input.tags);
      await db
        .update(conversations)
        .set({ tags })
        .where(eq(conversations.id, input.conversationId));
      return { tags };
    }),

  /** Every tag the caller can see, with how many conversations carry it. */
  tags: protectedProcedure.query(async ({ ctx }): Promise<TagCount[]> => {
    const result = await db.execute<{ tag: string; conversations: number }>(sql`
      SELECT tag, COUNT(*)::int AS conversations
      FROM conversations c
      CROSS JOIN LATERAL jsonb_array_elements_text(c.tags) AS tag
      JOIN workspaces ON workspaces.id = c.workspace_id
      WHERE ${workspaceAccessPredicate(ctx.user.id)}
        AND c.archived_at IS NULL
      GROUP BY tag
      ORDER BY conversations DESC, tag ASC
      LIMIT 100
    `);
    return (result.rows ?? []).map((row) => ({
      tag: row.tag,
      conversations: Number(row.conversations),
    }));
  }),

  /**
   * The same grounded question, answered by 2-4 models side by side.
   *
   * Nothing is stored: this is a comparison, not a turn. Keeping a column sends
   * that answer through the normal chat path, where it is persisted and cited.
   */
  compareAnswers: protectedProcedure
    .input(compareAnswersInputSchema)
    .mutation(async ({ ctx, input }): Promise<CompareAnswersResult> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId, 'reader');
      const models = [...new Set(input.models.map((model) => model.trim()))]
        .filter((model) => model !== '')
        .slice(0, CHAT_COMPARE_MAX_MODELS);
      if (models.length < 2) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Comparing needs at least two different models',
        });
      }
      await consumeModelBudgetTrpc(ctx.user.id, models.length);
      return compareAnswers({
        workspaceId: input.workspaceId,
        userId: ctx.user.id,
        question: input.question,
        models,
        persona: input.persona,
        ...(input.sourceLanes ? { sourceLanes: input.sourceLanes } : {}),
      });
    }),

  /**
   * Rename a tag everywhere it is used, or remove it (`to: null`).
   *
   * Tags are values on the conversation, not rows in a registry, so a rename is
   * a rewrite of each array: the old value is dropped and the new one added. If
   * the target already exists on a conversation the two merge, which is what a
   * reader means by renaming into an existing tag. Only conversations the caller
   * can edit are touched — a shared reader's labels are not the caller's to
   * rewrite.
   */
  renameTag: protectedProcedure
    .input(
      z.object({
        from: z.string().trim().min(1).max(40),
        to: z.string().trim().min(1).max(40).nullable(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ changed: number }> => {
      const append = input.to
        ? sql`|| ARRAY[${input.to}]::text[]`
        : sql.empty();
      const result = await db.execute(sql`
        WITH target AS (
          SELECT c.id, c.tags
          FROM conversations c
          JOIN workspaces ON workspaces.id = c.workspace_id
          WHERE c.tags ? ${input.from}
            AND ${workspaceEditPredicate(ctx.user.id)}
        ), rebuilt AS (
          SELECT id, COALESCE((
            SELECT jsonb_agg(value ORDER BY value)
            FROM (
              SELECT DISTINCT unnest(
                array_remove(
                  ARRAY(SELECT jsonb_array_elements_text(target.tags)),
                  ${input.from}
                ) ${append}
              ) AS value
            ) distinct_values
          ), '[]'::jsonb) AS tags
          FROM target
        )
        UPDATE conversations
        SET tags = rebuilt.tags
        FROM rebuilt
        WHERE conversations.id = rebuilt.id
        RETURNING conversations.id
      `);
      return { changed: result.rows?.length ?? 0 };
    }),

  /**
   * Show a different answer for the same question. Regenerating keeps every
   * answer, so the learner can compare rather than lose the first one.
   */
  selectAnswer: protectedProcedure.input(selectAnswerInputSchema).mutation(
    async ({
      ctx,
      input,
    }): Promise<{
      messageId: string;
      answerIndex: number;
      answerCount: number;
      content: string;
    }> => {
      const [row] = await db
        .select()
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(
          and(
            eq(messages.id, input.messageId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Message not found',
        });
      }
      const message = row.messages;
      const history: AnswerHistory | null = message.answerHistory ?? null;
      if (!history || history.versions.length === 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'This answer has no other versions',
        });
      }
      const next = selectVersion(history, input.index);
      const version = activeVersion(next);
      if (!version) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Answer not found' });
      }
      await db
        .update(messages)
        .set({
          content: version.content,
          sources: (version.sources as Source[] | null) ?? null,
          usage: version.usage,
          answerHistory: next,
        })
        .where(eq(messages.id, message.id));
      return {
        messageId: message.id,
        answerIndex: next.active + 1,
        answerCount: next.versions.length,
        content: version.content,
      };
    },
  ),

  /** Archive or restore a conversation without deleting it. */
  /** Rename a conversation from wherever it is listed. */
  rename: protectedProcedure
    .input(
      conversationIdSchema.extend({
        title: z.string().trim().min(1).max(120),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ title: string }> => {
      await assertConversationOwnership(
        ctx.user.id,
        input.conversationId,
        'editor',
      );
      const [updated] = await db
        .update(conversations)
        .set({ title: input.title })
        .where(eq(conversations.id, input.conversationId))
        .returning({ title: conversations.title });
      if (!updated) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Conversation not found',
        });
      }
      return { title: updated.title };
    }),

  archive: protectedProcedure
    .input(conversationIdSchema.extend({ archived: z.boolean() }))
    .mutation(async ({ ctx, input }): Promise<{ archived: boolean }> => {
      await assertConversationOwnership(
        ctx.user.id,
        input.conversationId,
        'editor',
      );
      await db
        .update(conversations)
        .set({ archivedAt: input.archived ? new Date() : null })
        .where(eq(conversations.id, input.conversationId));
      return { archived: input.archived };
    }),

  delete: protectedProcedure
    .input(conversationIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      await assertConversationOwnership(
        ctx.user.id,
        input.conversationId,
        'editor',
      );
      const [deleted] = await db
        .delete(conversations)
        .where(eq(conversations.id, input.conversationId))
        .returning({ id: conversations.id });
      if (!deleted) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Conversation not found',
        });
      }
      return { deleted: true };
    }),

  /**
   * Streaming RAG chat with persistence. Every exchange is stored:
   * the user message is inserted before the stream starts and the
   * assistant reply (with its sources) after it finishes.
   *
   * Event protocol:
   *   { type: 'conversation', conversationId } -> persisted conversation
   *   { type: 'sources', sources }  -> retrieval results, pre-stream
   *   { type: 'token', token }      -> incremental LLM output
   *   { type: 'done', sources }     -> completion (final citations)
   *   { type: 'error', message }    -> terminal failure
   */
  /** Models the provider offers, with whatever capabilities it declares. */
  modelOptions: protectedProcedure.query(async () => discoverModelOptions()),

  /**
   * Per-conversation model and reasoning effort (issue #135). `null` clears the
   * override so the conversation follows the instance setting again.
   */
  conversationSettings: protectedProcedure
    .input(conversationSettingsInputSchema)
    .mutation(async ({ ctx, input }) => {
      await assertConversationOwnership(
        ctx.user.id,
        input.conversationId,
        'editor',
      );
      const patch: {
        model?: string | null;
        reasoningEffort?: string | null;
      } = {};
      if (input.model !== undefined) patch.model = input.model;
      if (input.reasoningEffort !== undefined) {
        patch.reasoningEffort = input.reasoningEffort;
      }
      const [updated] = await db
        .update(conversations)
        .set(patch)
        .where(eq(conversations.id, input.conversationId))
        .returning({
          model: conversations.model,
          reasoningEffort: conversations.reasoningEffort,
        });
      return {
        model: updated?.model ?? null,
        reasoningEffort: updated?.reasoningEffort ?? null,
      };
    }),

  stream: protectedProcedure
    .input(chatStreamInputSchema)
    .subscription(({ ctx, input }) =>
      observable<ChatEvent>((emit) => {
        let cancelled = false;

        const run = async (): Promise<void> => {
          /** The answer a regenerate replaces in place (kept as a version). */
          let regenerateTargetId: string | null = null;
          // Temporary conversations are the one place where the client's turns
          // are trusted: nothing is persisted, so the request itself is the
          // only history there is. It is still bounded by the contract (20 turns
          // × 8000 chars) and never used for a persisted conversation.
          const temporary = input.temporary === true;
          // What a *new* conversation is created as. A request that omits the
          // flag adopts the conversation's own mode later; only a brand-new
          // conversation can fall back to the default.
          const requestedGrounded = input.grounded ?? true;
          let conversation = input.conversationId ?? null;
          const isNewConversation = conversation === null;
          try {
            const [workspace] = await db
              .select({ id: workspaces.id })
              .from(workspaces)
              .where(
                and(
                  eq(workspaces.id, input.workspaceId),
                  workspaceAccessPredicate(ctx.user.id),
                ),
              )
              .limit(1);
            if (!workspace) {
              throw new TRPCError({
                code: 'NOT_FOUND',
                message: 'Workspace not found',
              });
            }

            // Images attached to this turn are resolved up front: a bad
            // attachment fails before any message is persisted.
            const attachedImages = await loadAttachedImages(
              input.workspaceId,
              input.imageDocumentIds ?? [],
            );
            const attachedImageIds = attachedImages.map(
              (image) => image.documentId,
            );

            // A reused conversation must belong to the workspace the caller
            // owns; otherwise any conversation id could be written to.
            if (conversation) {
              const [existing] = await db
                .select({ id: conversations.id })
                .from(conversations)
                .where(
                  and(
                    eq(conversations.id, conversation),
                    eq(conversations.workspaceId, input.workspaceId),
                  ),
                )
                .limit(1);
              if (!existing) {
                throw new TRPCError({
                  code: 'NOT_FOUND',
                  message: 'Conversation not found',
                });
              }
            }

            // One paid model answer per turn; check the account's daily
            // budget before creating a conversation or doing retrieval work.
            await consumeModelBudgetTrpc(ctx.user.id, 1);

            // Start (or reuse) a conversation. Temporary chats persist nothing
            // at all: `conversation` stays null and every write below is gated.
            if (!conversation && !temporary) {
              // A model chosen before the first message becomes the
              // conversation's own setting: the request is the only place the
              // choice exists at this point, and reloading the conversation must
              // bring it back. The effort is stored only when the provider
              // accepts it, so the row never holds a value we would not send.
              const requestedModel = input.model?.trim() || null;
              const requestedEffort = input.reasoningEffort
                ? await reasoningEffortFor(
                    requestedModel ?? (await getSetting('openai.model')),
                    input.reasoningEffort,
                  )
                : undefined;
              const [created] = await db
                .insert(conversations)
                .values({
                  workspaceId: input.workspaceId,
                  title:
                    input.message.trim().length > 48
                      ? `${input.message.trim().slice(0, 48)}…`
                      : input.message.trim(),
                  model: requestedModel,
                  reasoningEffort: requestedEffort?.value ?? null,
                  grounded: requestedGrounded,
                })
                .returning();
              conversation = created?.id ?? null;
            }
            if (!conversation && !temporary) {
              throw new TRPCError({
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Failed to create conversation',
              });
            }

            // Resolve the question this request answers. For a regenerate
            // the last persisted user message is re-used and the trailing
            // assistant/error row is replaced; otherwise the new message is
            // stored as a user turn.
            let query = input.message;
            let currentUserMessageId: string | undefined;
            let regenerateImageIds: string[] = [];
            if (temporary) {
              // Nothing to store and nothing to replace: the turn is answered
              // straight from the client-supplied history.
            } else if (input.regenerate && conversation) {
              const [lastUser] = await db
                .select({
                  id: messages.id,
                  content: messages.content,
                  attachments: messages.attachments,
                })
                .from(messages)
                .where(
                  and(
                    eq(messages.conversationId, conversation),
                    eq(messages.role, 'user'),
                  ),
                )
                .orderBy(desc(messages.createdAt), desc(messages.id))
                .limit(1);
              if (!lastUser) {
                throw new TRPCError({
                  code: 'BAD_REQUEST',
                  message: 'Nothing to regenerate in this conversation',
                });
              }
              query = lastUser.content;
              currentUserMessageId = lastUser.id;
              regenerateImageIds = lastUser.attachments?.imageDocumentIds ?? [];
              // Replace the answer that follows this question in place rather
              // than deleting it: its text becomes a version, so the learner
              // can compare. It must be the row *after* the question, not the
              // last assistant row overall — after an edit, the last assistant
              // belongs to an earlier turn and replacing it would move an old
              // answer forward.
              const ordered = await db
                .select({ id: messages.id, role: messages.role })
                .from(messages)
                .where(eq(messages.conversationId, conversation))
                .orderBy(asc(messages.createdAt), asc(messages.id));
              const index = ordered.findIndex((row) => row.id === lastUser.id);
              const next = index === -1 ? undefined : ordered[index + 1];
              regenerateTargetId =
                next && next.role === 'assistant' ? next.id : null;
            } else if (conversation) {
              const [inserted] = await db
                .insert(messages)
                .values({
                  conversationId: conversation,
                  role: 'user',
                  userId: ctx.user.id,
                  content: input.message,
                  attachments:
                    attachedImageIds.length > 0
                      ? { imageDocumentIds: attachedImageIds }
                      : null,
                })
                .returning({ id: messages.id });
              currentUserMessageId = inserted?.id;
            }
            if (cancelled) return;
            // A temporary chat has no id: the client keeps the transcript.
            emit.next({
              type: 'conversation',
              conversationId: conversation ?? '',
            });

            // Title the conversation in the background - only once, when the
            // conversation is created. Regenerating titles on every message
            // burned an extra LLM call per turn and renamed conversations to
            // match their latest question. Failures keep the fallback title.
            if (isNewConversation && conversation) {
              const firstMessage = input.message;
              const titleModel = input.model?.trim() || null;
              void (async () => {
                try {
                  const title = await generateConversationTitle(
                    firstMessage,
                    conversation ?? undefined,
                    titleModel,
                  );
                  await db
                    .update(conversations)
                    .set({ title })
                    .where(eq(conversations.id, conversation));
                } catch {
                  // Non-fatal: keep the fallback title.
                }
              })();
            }

            // Build history from the persisted conversation (never from
            // client-supplied turns): errors are excluded, as is the message
            // currently being answered. A temporary chat has no persisted
            // conversation, so its own bounded turns are the history.
            const history: ChatHistoryItem[] = temporary
              ? input.history.slice(-10).map((turn) => ({
                  role: turn.role,
                  content: turn.content,
                }))
              : await loadConversationHistory(
                  conversation as string,
                  currentUserMessageId,
                );

            // Model and reasoning effort: request → conversation → setting.
            // A temporary chat has no conversation to read, so it uses the
            // request (or the default) and forgets it afterwards.
            const conversationDefaults = conversation
              ? (
                  await db
                    .select({
                      model: conversations.model,
                      reasoningEffort: conversations.reasoningEffort,
                      grounded: conversations.grounded,
                    })
                    .from(conversations)
                    .where(eq(conversations.id, conversation))
                    .limit(1)
                )[0]
              : undefined;
            const model =
              input.model?.trim() ||
              conversationDefaults?.model?.trim() ||
              undefined;
            const grounded =
              input.grounded ??
              conversationDefaults?.grounded ??
              requestedGrounded;

            if (
              conversation &&
              !temporary &&
              input.grounded !== undefined &&
              conversationDefaults?.grounded !== input.grounded
            ) {
              await db
                .update(conversations)
                .set({ grounded: input.grounded })
                .where(eq(conversations.id, conversation));
            }

            const effort = await reasoningEffortFor(
              model ?? (await getSetting('openai.model')),
              input.reasoningEffort ??
                conversationDefaults?.reasoningEffort ??
                undefined,
            );

            // A regenerate request carries no image ids; reuse the ones the
            // original turn stored so the answer still sees the image.
            const turnImages =
              attachedImages.length > 0
                ? attachedImages
                : await loadAttachedImages(
                    input.workspaceId,
                    input.regenerate ? regenerateImageIds : [],
                  );
            // A plain chat skips retrieval entirely — no embedding call, no
            // search, and no sources event, so the client never shows a source
            // panel for an answer that has none.
            // Composer mentions scope the question: keep only the requested
            // documents that actually live in this topic, so an id from
            // somewhere else can never widen what retrieval reads.
            const scopedDocumentIds =
              input.documentIds && input.documentIds.length > 0
                ? await topicDocumentIds(input.workspaceId, input.documentIds)
                : undefined;
            // Workspaces whose sources this topic uses are searched with it. The
            // share is a grant to those sources, so the
            // reader's own access is re-checked here: a membership can be
            // revoked after the attach.
            const sharedWorkspaceIds = await readableSourceWorkspaceIds(
              ctx.user.id,
              input.workspaceId,
            );
            const retrieval = grounded
              ? await retrieveForChat({
                  workspaceId: input.workspaceId,
                  ...(sharedWorkspaceIds.length > 0
                    ? { sourceWorkspaceIds: sharedWorkspaceIds }
                    : {}),
                  query,
                  history,
                  ...(conversation ? { sessionId: conversation } : {}),
                  attachedDocumentIds: turnImages.map(
                    (image) => image.documentId,
                  ),
                  ...(scopedDocumentIds && scopedDocumentIds.length > 0
                    ? { documentIds: scopedDocumentIds }
                    : {}),
                  ...(input.sourceLanes
                    ? { sourceLanes: input.sourceLanes }
                    : {}),
                })
              : null;
            const sources = retrieval?.sources ?? [];
            if (cancelled) return;
            if (retrieval) {
              emit.next({
                type: 'sources',
                sources,
                query: retrieval.searchQuery,
                retrieval: retrieval.debug,
              });
            }

            const stream = await streamAnswer(
              {
                query,
                history,
                ...(model ? { model } : {}),
                ...(effort ? { reasoning: effort } : {}),
                grounded,
                sources,
                userId: ctx.user.id,
                persona: input.persona,
                images: turnImages.map((image) => ({
                  dataUrl: image.dataUrl,
                  title: image.title,
                })),
                visionMode: input.visionMode,
              },
              conversation ?? undefined,
            );

            let answer = '';
            // Populated when the provider supports stream usage (OpenAI does
            // with stream_options.include_usage; compatible providers may not).
            let usage: {
              promptTokens: number;
              completionTokens: number;
              totalTokens: number;
            } | null = null;
            // P-1: time to first token and reported token usage, per answer.
            const answerStartedAt = performance.now();
            let firstTokenAt: number | null = null;
            for await (const chunk of stream) {
              if (cancelled) return;
              const token = chunk.choices[0]?.delta?.content;
              if (token) {
                if (firstTokenAt === null) {
                  firstTokenAt = performance.now();
                  chatTtft.observe((firstTokenAt - answerStartedAt) / 1000);
                }
                answer += token;
                emit.next({ type: 'token', token });
              }
              if (chunk.usage) {
                usage = {
                  promptTokens: chunk.usage.prompt_tokens,
                  completionTokens: chunk.usage.completion_tokens,
                  totalTokens: chunk.usage.total_tokens,
                };
                chatTokens.inc({ kind: 'prompt' }, chunk.usage.prompt_tokens);
                chatTokens.inc(
                  { kind: 'completion' },
                  chunk.usage.completion_tokens,
                );
              }
            }
            if (cancelled) return;

            // Mark the sources the answer actually cited (citation integrity)
            // and persist them with the inspector payload.
            const cited = new Set(validateCitations(answer, sources.length));
            const citedSources: Source[] = sources.map((source, index) => ({
              ...source,
              cited: cited.has(index + 1),
            }));
            // Citation numbers belong to the conversation: a document keeps
            // the number it first received, so "source 3" means the same
            // source three answers later.
            const numberedSources = conversation
              ? assignCitationNumbers(
                  citedSources,
                  await conversationSources(conversation),
                )
              : citedSources;
            const messageId = conversation
              ? await persistAssistantMessage(
                  conversation,
                  ctx.user.id,
                  answer,
                  numberedSources,
                  usage,
                  'answer',
                  retrieval?.debug,
                  regenerateTargetId,
                )
              : null;
            if (!messageId && conversation) {
              throw new Error('Failed to persist the assistant message');
            }
            emit.next({
              type: 'done',
              sources: numberedSources,
              ...(messageId ? { messageId } : {}),
            });
          } catch (error) {
            if (cancelled) return;
            // Provider errors can embed whole HTML pages (wrong base URL,
            // gateway errors) - keep the surfaced message readable.
            const message =
              error instanceof Error
                ? friendlyErrorMessage(error)
                : 'Unknown error occurred';
            if (conversation) {
              await persistAssistantMessage(
                conversation,
                ctx.user.id,
                message,
                [],
                null,
                'error',
                null,
                regenerateTargetId,
              ).catch(() => undefined);
            }
            emit.next({ type: 'error', message });
          } finally {
            // The observable may already be closed (client disconnected) -
            // completing again throws ERR_INVALID_STATE and would crash the
            // process.
            if (!cancelled) {
              try {
                emit.complete();
              } catch {
                // already closed - nothing to do
              }
            }
          }
        };

        void run();
        return () => {
          cancelled = true;
        };
      }),
    ),
});

/**
 * Last `limit` non-error turns of a conversation, oldest first, excluding
 * the message currently being answered. Used instead of the client-supplied
 * `history` so a buggy or hostile client cannot inject assistant turns.
 */
async function loadConversationHistory(
  conversationId: string,
  excludeMessageId: string | undefined,
  limit = 10,
): Promise<ChatHistoryItem[]> {
  const rows = await db
    .select({
      id: messages.id,
      role: messages.role,
      content: messages.content,
    })
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, conversationId),
        ne(messages.kind, 'error'),
      ),
    )
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(limit + 1);

  return rows
    .filter((row) => row.id !== excludeMessageId)
    .slice(0, limit)
    .reverse()
    .map((row) => ({ role: row.role, content: row.content }));
}

/**
 * Requested document ids that belong to this topic. Anything else is dropped
 * rather than rejected: the learner asked for a scope, not a specific row.
 */
async function topicDocumentIds(
  workspaceId: string,
  documentIds: readonly string[],
): Promise<string[]> {
  const rows = await db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, workspaceId),
        inArray(documents.id, [...documentIds]),
      ),
    );
  return rows.map((row) => row.id);
}

/**
 * The documents already cited in this conversation, ordered by first
 * appearance. Aggregated in SQL so a long conversation costs one small result
 * instead of every message's JSONB payload in Node.
 */
async function conversationSources(
  conversationId: string,
): Promise<{ sources: { documentId: string }[] }[]> {
  const rows = await db.execute<{ document_id: string }>(sql`
    SELECT element->>'documentId' AS document_id
    FROM ${messages} AS m,
         jsonb_array_elements(m.sources) AS element
    WHERE m.conversation_id = ${conversationId}
      AND m.sources IS NOT NULL
      AND jsonb_typeof(m.sources) = 'array'
    GROUP BY 1
    ORDER BY MIN(m.created_at)
  `);
  return [
    {
      sources: (rows.rows ?? []).map((row) => ({
        documentId: row.document_id,
      })),
    },
  ];
}

async function persistAssistantMessage(
  conversationId: string,
  userId: string,
  content: string,
  sources: Source[],
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null = null,
  kind: 'answer' | 'error' = 'answer',
  retrievalDebug?: RetrievalDebug | null,
  /**
   * Replace this message in place (regenerate) instead of inserting. The text it
   * already had becomes a version, so the previous answer is still reachable.
   */
  replaceMessageId?: string | null,
): Promise<string | null> {
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
  const version = {
    content,
    sources: sources.length > 0 ? sources : null,
    usage,
    createdAt: new Date().toISOString(),
  };

  if (replaceMessageId) {
    const [existing] = await db
      .select()
      .from(messages)
      .where(eq(messages.id, replaceMessageId))
      .limit(1);
    if (existing) {
      const history = appendVersion(
        existing.answerHistory ?? null,
        {
          content: existing.content,
          sources: existing.sources,
          usage: existing.usage,
          createdAt: new Date(existing.createdAt).toISOString(),
        },
        version,
      );
      await db
        .update(messages)
        .set({
          kind,
          content,
          sources: sources.length > 0 ? sources : null,
          usage,
          retrievalDebug: retrievalDebug ?? null,
          answerHistory: history,
        })
        .where(eq(messages.id, replaceMessageId));
      return replaceMessageId;
    }
    // The row vanished (deleted mid-stream): fall through to an insert.
  }

  const [inserted] = await db
    .insert(messages)
    .values({
      conversationId,
      role: 'assistant',
      kind,
      userId,
      content,
      sources: sources.length > 0 ? sources : null,
      usage,
      retrievalDebug: retrievalDebug ?? null,
      answerHistory: { active: 0, versions: [version] },
    })
    .returning({ id: messages.id });
  return inserted?.id ?? null;
}
