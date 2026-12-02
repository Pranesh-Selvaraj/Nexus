-- Collections are gone: any topic can use another topic's sources.
--
-- The table is renamed rather than recreated so existing attachments survive as
-- shares; the flag that made a workspace "a collection" is dropped, because that
-- distinction was only ever presentation.
ALTER TABLE "workspace_collections" RENAME TO "workspace_shares";--> statement-breakpoint
ALTER TABLE "workspace_shares" RENAME COLUMN "collection_id" TO "source_workspace_id";--> statement-breakpoint
ALTER INDEX "workspace_collections_collection_idx" RENAME TO "workspace_shares_source_idx";--> statement-breakpoint
ALTER TABLE "workspaces" DROP COLUMN IF EXISTS "is_collection";
