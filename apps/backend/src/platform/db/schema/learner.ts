import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * The learner model (phase 15a).
 *
 * Three small tables instead of a profile document:
 * - `learner_profiles` holds pacing preferences that apply across topics.
 * - `topic_goals` holds what this member wants from one topic. Personal by
 *   construction, like study state (ADR 0008): a shared topic can have a
 *   different goal for every member.
 * - `learning_evidence` is the append-only ledger of what happened. The planner
 *   reads the latest session feedback from it; future strategies can read the
 *   rest without remodelling.
 */

export const learnerProfiles = pgTable('learner_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** How long a planned session should run; one of 5, 10, 15, 25, 40. */
  sessionMinutes: integer('session_minutes').notNull().default(15),
  /** Phase 15c: quiet in-app suggestions, enabled by default. */
  proactiveEnabled: boolean('proactive_enabled').notNull().default(true),
  /** Maximum proactive prompts per local day (1–3). */
  proactiveDailyCap: integer('proactive_daily_cap').notNull().default(1),
  /** Minutes from midnight (0–1439) in `timezone`; equal values disable quiet hours. */
  quietStartMinute: integer('quiet_start_minute')
    .notNull()
    .default(22 * 60),
  quietEndMinute: integer('quiet_end_minute')
    .notNull()
    .default(8 * 60),
  timezone: text('timezone').notNull().default('UTC'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const topicGoals = pgTable(
  'topic_goals',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goal: text('goal').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('topic_goals_user_id_idx').on(table.userId),
  ],
);

/**
 * Kinds written today:
 * - card_review: one FSRS review (`sourceId` = card review id)
 * - quiz_attempt: one submitted quiz (`sourceId` = attempt id)
 * - weak_check: one checked weak-spot question (`sourceId` = question id)
 * - session_feedback: how a tutor session felt (`sourceId` null)
 * - proactive_prompt: a non-blocking tutor suggestion was delivered
 * - plan_started: the learner pressed Start on a tutor plan
 * - teach_back: a teach-back explanation was graded against sources
 *
 * `workspaceId` cascades with the topic: deleting a topic deletes the evidence
 * about it, because the evidence names the topic's cards and questions.
 */
export const learningEvidence = pgTable(
  'learning_evidence',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    sourceId: uuid('source_id'),
    outcome: text('outcome').notNull(),
    detail: jsonb('detail').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('learning_evidence_user_workspace_created_idx').on(
      table.userId,
      table.workspaceId,
      table.createdAt,
    ),
    index('learning_evidence_user_kind_created_idx').on(
      table.userId,
      table.kind,
      table.createdAt,
    ),
  ],
);

/**
 * "Not now" on a plan is a two-hour pause for one topic, not a hidden card.
 * The row expires by time; the learner can also resume immediately.
 */
export const tutorSnoozes = pgTable(
  'tutor_snoozes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    snoozedUntil: timestamp('snoozed_until', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.workspaceId] }),
    index('tutor_snoozes_user_until_idx').on(table.userId, table.snoozedUntil),
  ],
);
