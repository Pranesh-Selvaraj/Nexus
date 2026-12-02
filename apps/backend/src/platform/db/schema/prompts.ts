import { sql } from 'drizzle-orm';
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';

/**
 * A learner's saved prompts (the `/` library).
 *
 * Personal, not workspace-scoped: a prompt is how *you* ask, and it should follow
 * you between topics. Variables are not stored — they are parsed from the body
 * on read, so editing the text can never leave stale variable metadata behind.
 */
export const prompts = pgTable(
  'prompts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    body: text('body').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('prompts_user_id_idx').on(table.userId),
    uniqueIndex('prompts_user_name_idx').on(table.userId, table.name),
  ],
);
