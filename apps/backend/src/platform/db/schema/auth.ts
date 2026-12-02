import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  /**
   * A disabled account keeps its data but cannot sign in: login is refused,
   * existing sessions are signed out, and its API keys stop authenticating. This
   * is the reversible half of account removal.
   */
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  /**
   * Email digests of unread notifications: `off` (the default — a self-hosted
   * install often has no mail provider), `daily` or `weekly`.
   */
  emailDigest: text('email_digest').notNull().default('off'),
  /** When the last digest was actually delivered, so "daily" means 24h since. */
  digestSentAt: timestamp('digest_sent_at', { withTimezone: true }),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // sha256 hex of the bearer token - the raw token is only ever sent to
    // the browser as an httpOnly cookie
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Browser label captured at sign-in, so a session list is actionable. */
    userAgent: text('user_agent'),
    ip: text('ip'),
    /**
     * Touched at most hourly by session lookups: enough to order a session list
     * by "last used" without turning every request into a write.
     */
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Public API access (P-5): scoped API keys for the REST v1 surface
// ---------------------------------------------------------------------------
