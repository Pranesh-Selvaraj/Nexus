import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgTable,
  primaryKey,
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

/**
 * Per-account daily action counters (phase 15c): one row per
 * `(user, kind, UTC day)`. Used for the model-call and research-proposal
 * budgets; a limit of 0 disables the ceiling in settings while the counter
 * still records what happened.
 */
export const dailyActionUsage = pgTable(
  'daily_action_usage',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** `model_call` or `research_proposal`. */
    kind: text('kind').notNull(),
    /** UTC calendar day, `YYYY-MM-DD`. */
    day: text('day').notNull(),
    count: integer('count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.day] })],
);
