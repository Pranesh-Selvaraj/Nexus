-- Phase 11a — collaboration (issues #102, #103, #104)
--
-- Three new tables (comments, workspace_audit_events, workspace_invitations)
-- and the per-member study state split. The statement order matters:
-- card_states must exist before the FSRS columns leave `flashcards`, and
-- card_reviews.user_id must be backfilled before it becomes NOT NULL.

CREATE TABLE "comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body_md" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_user_id" uuid,
	"actor_label" text,
	"target_user_id" uuid,
	"target_label" text,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "workspace_role" DEFAULT 'reader' NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "card_states" (
	"user_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stability" real DEFAULT 0 NOT NULL,
	"difficulty" real DEFAULT 0 NOT NULL,
	"elapsed_days" integer DEFAULT 0 NOT NULL,
	"scheduled_days" integer DEFAULT 0 NOT NULL,
	"learning_steps" integer DEFAULT 0 NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"state" integer DEFAULT 0 NOT NULL,
	"last_review_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_states_user_id_card_id_pk" PRIMARY KEY("user_id","card_id")
);
--> statement-breakpoint
DROP INDEX "flashcards_due_at_idx";--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_audit_events" ADD CONSTRAINT "workspace_audit_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_states" ADD CONSTRAINT "card_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_states" ADD CONSTRAINT "card_states_card_id_flashcards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."flashcards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comments_target_idx" ON "comments" USING btree ("workspace_id","target_kind","target_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_audit_events_workspace_idx" ON "workspace_audit_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_invitations_workspace_idx" ON "workspace_invitations" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "workspace_invitations_email_idx" ON "workspace_invitations" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_invitations_pending_idx" ON "workspace_invitations" USING btree ("workspace_id","email") WHERE accepted_at IS NULL AND revoked_at IS NULL;--> statement-breakpoint
CREATE INDEX "card_states_due_idx" ON "card_states" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE INDEX "card_states_card_id_idx" ON "card_states" USING btree ("card_id");--> statement-breakpoint
-- The audit trail is append-only in the database, not just by convention
-- (ADR 0007): UPDATE always raises, and DELETE raises unless the topic itself
-- is being deleted (the cascade has already removed the parent row). Actor
-- labels are captured at write time, so deleting an account never touches an
-- audit row.
CREATE OR REPLACE FUNCTION "workspace_audit_events_append_only"()
RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'UPDATE' THEN
		RAISE EXCEPTION 'workspace_audit_events is append-only (event %, operation %)', OLD.id, TG_OP;
	END IF;
	IF EXISTS (SELECT 1 FROM "workspaces" w WHERE w.id = OLD.workspace_id) THEN
		RAISE EXCEPTION 'workspace_audit_events is append-only (event %, operation %)', OLD.id, TG_OP;
	END IF;
	RETURN OLD;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "workspace_audit_events_no_update"
BEFORE UPDATE OR DELETE ON "workspace_audit_events"
FOR EACH ROW EXECUTE FUNCTION "workspace_audit_events_append_only"();--> statement-breakpoint
-- Per-member study state (issue #104, ADR 0008): existing FSRS scheduling
-- belonged to the whole topic, so it is migrated to the topic creator — the
-- only member whose reviews produced it under the old model.
ALTER TABLE "card_reviews" ADD COLUMN "user_id" uuid;--> statement-breakpoint
INSERT INTO "card_states" (
	"user_id", "card_id", "due_at", "stability", "difficulty", "elapsed_days",
	"scheduled_days", "learning_steps", "reps", "lapses", "state", "last_review_at"
)
SELECT w."user_id", c."id", c."due_at", c."stability", c."difficulty",
	c."elapsed_days", c."scheduled_days", c."learning_steps", c."reps",
	c."lapses", c."state", c."last_review_at"
FROM "flashcards" c
JOIN "decks" d ON d."id" = c."deck_id"
JOIN "workspaces" w ON w."id" = d."workspace_id"
WHERE c."reps" > 0 OR c."state" > 0 OR c."last_review_at" IS NOT NULL
ON CONFLICT ("user_id", "card_id") DO NOTHING;--> statement-breakpoint
UPDATE "card_reviews" r
SET "user_id" = w."user_id"
FROM "flashcards" c
JOIN "decks" d ON d."id" = c."deck_id"
JOIN "workspaces" w ON w."id" = d."workspace_id"
WHERE c."id" = r."card_id" AND r."user_id" IS NULL;--> statement-breakpoint
ALTER TABLE "card_reviews" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "card_reviews" ADD CONSTRAINT "card_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_reviews_user_id_idx" ON "card_reviews" USING btree ("user_id","reviewed_at");--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "due_at";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "stability";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "difficulty";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "elapsed_days";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "scheduled_days";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "learning_steps";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "reps";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "lapses";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "state";--> statement-breakpoint
ALTER TABLE "flashcards" DROP COLUMN "last_review_at";
