CREATE TABLE "workspace_collections" (
	"workspace_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_collections_workspace_id_collection_id_pk" PRIMARY KEY("workspace_id","collection_id")
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "is_collection" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_collections" ADD CONSTRAINT "workspace_collections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_collections" ADD CONSTRAINT "workspace_collections_collection_id_workspaces_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_collections_collection_idx" ON "workspace_collections" USING btree ("collection_id");