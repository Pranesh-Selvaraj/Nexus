import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Source, SourceLane, TeachbackEvaluation } from '@nexus/contracts';
import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * One teach-back attempt: the learner's explanation, the retrieved sources it
 * was graded against, the grounded evaluation and an honest `insufficient`
 * state when the chosen lane had no relevant evidence.
 */
export const teachbackAttempts = pgTable(
  'teachback_attempts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    concept: text('concept').notNull(),
    explanation: text('explanation').notNull(),
    lanes: jsonb('lanes')
      .$type<SourceLane[]>()
      .notNull()
      .default(sql`'["learner","researched"]'::jsonb`),
    /** `graded` or `insufficient`. */
    status: text('status').notNull(),
    evaluation: jsonb('evaluation').$type<TeachbackEvaluation | null>(),
    sources: jsonb('sources')
      .$type<Source[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    message: text('message'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('teachback_attempts_workspace_user_created_idx').on(
      table.workspaceId,
      table.userId,
      table.createdAt,
    ),
  ],
);
