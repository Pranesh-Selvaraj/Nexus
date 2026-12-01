DROP TABLE "folder_assignments" CASCADE;--> statement-breakpoint
DROP TABLE "folders" CASCADE;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "grounded" boolean DEFAULT true NOT NULL;