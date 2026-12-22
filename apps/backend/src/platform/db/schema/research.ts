import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { ResearchCandidate, ResearchOutlineItem } from '@nexus/contracts';
import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * A source scout proposal (phase 15b): the learner gave a goal, level and
 * timeframe; Nexus searched the web and stored what it found. Nothing is
 * ingested until the learner approves specific URLs — this row is the
 * approval gate and the audit trail of what was proposed.
 */
export const researchProposals = pgTable(
  'research_proposals',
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
    goal: text('goal').notNull(),
    level: text('level'),
    timeframe: text('timeframe'),
    status: text('status').notNull().default('proposed'),
    candidates: jsonb('candidates')
      .$type<ResearchCandidate[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    outline: jsonb('outline')
      .$type<ResearchOutlineItem[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: jsonb('notes')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('research_proposals_workspace_id_idx').on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);
