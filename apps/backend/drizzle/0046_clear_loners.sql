CREATE TABLE "teachback_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"concept" text NOT NULL,
	"explanation" text NOT NULL,
	"lanes" jsonb DEFAULT '["learner","researched"]'::jsonb NOT NULL,
	"status" text NOT NULL,
	"evaluation" jsonb,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "teachback_attempts" ADD CONSTRAINT "teachback_attempts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teachback_attempts" ADD CONSTRAINT "teachback_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "teachback_attempts_workspace_user_created_idx" ON "teachback_attempts" USING btree ("workspace_id","user_id","created_at");