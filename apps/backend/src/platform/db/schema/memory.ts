import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';

/**
 * Tutor memories: short facts a learner asked Nexus to remember about them.
 *
 * Personal by construction — the row belongs to one user and is only read for
 * that user's prompts; it is never shared with a workspace. A flat list, not a
 * graph: the point is a handful of sentences ("I'm preparing for Goethe B1",
 * "prefer worked examples"), not a knowledge base.
 */
export const memories = pgTable(
  'memories',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('memories_user_id_idx').on(table.userId)],
);
