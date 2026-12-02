import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { WorkspaceMetadata } from '@nexus/contracts';
import { users } from './auth.js';
import { workspaceRoleEnum } from './enums.js';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    /**
     * What this topic is (issue #150). Stored rather than derived from the pack
     * metadata, so a hand-made topic has one too and the value survives a pack
     * being removed.
     */
    kind: text('kind').notNull().default('general'),
    /**
     * A collection is a workspace whose sources can be shared into topics. It
     * reuses the whole workspace machinery (members, roles, uploads, chunking)
     * so a shared library has the same permissions as everything else; it is
     * only excluded from the topic lists.
     */
    isCollection: boolean('is_collection').notNull().default(false),
    // Presentation/onboarding metadata: installed domain pack, icon, plan and
    // starter prompts. Null for ordinary topics.
    metadata: jsonb('metadata').$type<WorkspaceMetadata | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('workspaces_user_id_idx').on(table.userId)],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRoleEnum('role').notNull().default('reader'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('workspace_members_user_id_idx').on(table.userId),
  ],
);

export const workspaceShareLinks = pgTable(
  'workspace_share_links',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label'),
    // sha256 of the capability token; the token itself is shown once.
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('workspace_share_links_workspace_id_idx').on(table.workspaceId),
  ],
);

// ---------------------------------------------------------------------------
// Webhooks (P-5): user-configured endpoints notified when indexing finishes
// ---------------------------------------------------------------------------

/**
 * A topic including a collection's sources. The collection keeps its own
 * members and documents; attaching grants the topic's retrieval access to them,
 * and nothing is copied.
 */
export const workspaceCollections = pgTable(
  'workspace_collections',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.collectionId] }),
    index('workspace_collections_collection_idx').on(table.collectionId),
  ],
);
