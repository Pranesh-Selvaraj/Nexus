import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * Token spend from the public API.
 *
 * API answers are deliberately not stored as conversations (an integration is
 * not a learner's history), but the tokens they cost are real. This table keeps
 * them attributable to an account and a topic without polluting history.
 */
export const apiUsage = pgTable(
  'api_usage',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'set null',
    }),
    /** `ask` or `chat.completions`. */
    endpoint: text('endpoint').notNull(),
    model: text('model'),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('api_usage_created_idx').on(table.createdAt),
    index('api_usage_workspace_idx').on(table.workspaceId),
    index('api_usage_user_idx').on(table.userId),
  ],
);
