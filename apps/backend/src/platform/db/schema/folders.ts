import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './auth.js';
import { workspaces } from './workspaces.js';

/**
 * Sidebar folders (issue #137).
 *
 * Filing is **personal**, not a property of the workspace: a topic is shared
 * with members, but where *you* keep it in the rail is your own business. That
 * is why the folder belongs to the user and the assignment is a
 * `(user, workspace)` pair rather than a column on `workspaces` — one member
 * moving a topic must never rearrange somebody else's sidebar.
 */
export const folders = pgTable(
  'folders',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Manual order in the rail; ties fall back to creation time. */
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('folders_user_id_idx').on(table.userId),
    uniqueIndex('folders_user_id_name_key').on(table.userId, table.name),
  ],
);

export const folderAssignments = pgTable(
  'folder_assignments',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    folderId: uuid('folder_id')
      .notNull()
      .references(() => folders.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({
      name: 'folder_assignments_pkey',
      columns: [table.userId, table.workspaceId],
    }),
    index('folder_assignments_folder_id_idx').on(table.folderId),
  ],
);

export type Folder = typeof folders.$inferSelect;
export type FolderAssignment = typeof folderAssignments.$inferSelect;
