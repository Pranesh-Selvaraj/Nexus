import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { RetrievalDebug, Source } from '@nexus/contracts';
import type { AnswerHistory } from '../../../modules/chat/answer-history.js';
import { tsvector } from './types.js';
import { messageKindEnum, messageRoleEnum } from './enums.js';
import { workspaces } from './workspaces.js';
import { users } from './auth.js';

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /**
     * Per-conversation overrides (issue #135). Null means "use the instance
     * setting", so an existing conversation keeps following a later change to
     * the default until someone picks a model explicitly.
     */
    model: text('model'),
    reasoningEffort: text('reasoning_effort'),
    /**
     * Whether answers are grounded in this topic's sources (#158). `false` is
     * a plain assistant chat: no retrieval, no citations, no source panel. It
     * is stored per conversation so reopening a plain chat stays plain instead
     * of silently switching back to retrieval.
     */
    grounded: boolean('grounded').notNull().default(true),
    /**
     * Free-form tags for cross-topic recall ("exam-1", "chapter-4"). A JSONB
     * array with a GIN index: filtering is by containment, and a tag is removed
     * by rewriting the rows that carry it, so there is no tag registry to drift.
     */
    tags: jsonb('tags')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /**
     * Archived conversations stay in the database and out of the history list.
     * Archiving is the reversible alternative to deleting a long study thread.
     */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('conversations_workspace_id_idx').on(table.workspaceId),
    index('conversations_tags_idx').using('gin', table.tags),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: messageRoleEnum('role').notNull(),
    // 'error' rows carry a friendly error string instead of an answer; they
    // render distinctly and are excluded from the model's chat history.
    kind: messageKindEnum('kind').notNull().default('answer'),
    content: text('content').notNull(),
    sources: jsonb('sources').$type<Source[] | null>(),
    // Images attached to a user turn (vision chat); assistant turns leave it
    // null. Persisted so a reloaded conversation still shows the image.
    attachments: jsonb('attachments').$type<{
      imageDocumentIds: string[];
    } | null>(),
    usage: jsonb('usage').$type<{
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    } | null>(),
    /** Thumbs up/down on an assistant answer (feedback loop for retrieval). */
    feedback: text('feedback').$type<'up' | 'down' | null>(),
    /** Optional one-line reason for a 👎, so the signal can be acted on. */
    feedbackComment: text('feedback_comment'),
    /**
     * Every answer this turn has produced, with the active one marked. The row's
     * `content`/`sources`/`usage` stay the denormalised copy of the active
     * version, so history, export and retrieval keep working unchanged.
     */
    answerHistory: jsonb('answer_history').$type<AnswerHistory | null>(),
    /**
     * Search vector for the palette's message search (#82), generated from the
     * content with the `simple` configuration — the same one the query uses, so
     * any language matches and the column can never drift from the text.
     */
    contentFts: tsvector('content_fts').generatedAlwaysAs(
      sql`to_tsvector('simple', content)`,
    ),
    /**
     * Who asked. Null for rows written before attribution existed, and for
     * turns in a temporary chat (which stores nothing). Usage analytics group by
     * this, so "unattributed" is a visible bucket rather than a silent guess.
     */
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    /** Retrieval debug payload for the inspector (candidates, scores, query). */
    retrievalDebug: jsonb('retrieval_debug').$type<RetrievalDebug | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('messages_conversation_id_idx').on(table.conversationId),
    index('messages_content_fts_idx').using('gin', table.contentFts),
  ],
);

// ---------------------------------------------------------------------------
// Study loop: decks, flashcards (FSRS), reviews, notes/highlights, progress
// ---------------------------------------------------------------------------
