import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * Golden questions for retrieval, and the runs that scored them.
 *
 * A question names the documents that *should* be found; a run retrieves for it
 * and records Recall@k, MRR and nDCG@k. Runs are stored so "did this change make
 * retrieval worse?" is a comparison, not a memory.
 */
export const evaluationQuestions = pgTable(
  'evaluation_questions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    question: text('question').notNull(),
    /** Documents a correct answer must cite. */
    expectedDocumentIds: jsonb('expected_document_ids')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('evaluation_questions_workspace_idx').on(table.workspaceId),
  ],
);

export const evaluationRuns = pgTable(
  'evaluation_runs',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Retrieval cut the run was scored at. */
    k: integer('k').notNull(),
    /** Aggregate metrics (recall/mrr/ndcg/questions). */
    summary: jsonb('summary')
      .$type<{
        questions: number;
        recall: number;
        mrr: number;
        ndcg: number;
      }>()
      .notNull(),
    /** Per-question detail, so a regression can be traced to a question. */
    details: jsonb('details')
      .$type<
        Array<{
          questionId: string;
          question: string;
          expected: string[];
          retrieved: string[];
          hits: Array<{ documentId: string; rank: number }>;
          misses: string[];
          recall: number;
          reciprocalRank: number;
          ndcg: number;
        }>
      >()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('evaluation_runs_workspace_idx').on(table.workspaceId)],
);
