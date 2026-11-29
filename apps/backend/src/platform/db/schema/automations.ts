import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * Automations (issue #139): a named "when this happens, do that" rule scoped to
 * a topic.
 *
 * Deliberately narrow: a fixed set of triggers and actions, no expressions, no
 * scripts. The point is a learner stating a routine in a form, not a workflow
 * engine — and every action either writes inside Nexus or goes through the same
 * signed-webhook guard the manual webhooks use.
 */
export const automations = pgTable(
  'automations',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    /** `document.indexed` | `document.failed` | `note.created` */
    trigger: text('trigger').notNull(),
    /** `note.append` | `webhook.deliver` */
    actionType: text('action_type').notNull(),
    /** Action parameters; shape validated by the contract per action type. */
    actionConfig: jsonb('action_config')
      .$type<Record<string, string>>()
      .notNull(),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('automations_workspace_id_idx').on(table.workspaceId)],
);

/**
 * One firing. Kept per automation (cascade on delete) so the UI can answer
 * "did it work, and if not why" without a separate log store.
 */
export const automationRuns = pgTable(
  'automation_runs',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    automationId: uuid('automation_id')
      .notNull()
      .references(() => automations.id, { onDelete: 'cascade' }),
    trigger: text('trigger').notNull(),
    /** `ok` | `failed` */
    status: text('status').notNull(),
    detail: text('detail'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('automation_runs_automation_id_idx').on(
      table.automationId,
      table.createdAt,
    ),
  ],
);

export type Automation = typeof automations.$inferSelect;
export type AutomationRun = typeof automationRuns.$inferSelect;
