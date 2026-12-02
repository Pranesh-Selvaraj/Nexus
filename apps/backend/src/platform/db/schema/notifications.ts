import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';

/**
 * In-app notifications.
 *
 * Deliberately small: a recipient, a kind, one line of text and a link. Anything
 * that needs a conversation belongs in chat; this is the "something happened
 * while you were elsewhere" surface (a comment on your topic, a source that
 * failed to index).
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** `comment` | `document` | `membership` | `system`. */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    /** In-app link the notification opens. */
    href: text('href'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('notifications_user_idx').on(table.userId, table.readAt)],
);
