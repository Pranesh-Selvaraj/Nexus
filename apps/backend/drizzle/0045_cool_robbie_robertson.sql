CREATE TABLE "daily_action_usage" (
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_action_usage_user_id_kind_day_pk" PRIMARY KEY("user_id","kind","day")
);
--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN "proactive_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN "proactive_daily_cap" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN "quiet_start_minute" integer DEFAULT 1320 NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN "quiet_end_minute" integer DEFAULT 480 NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN "timezone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_action_usage" ADD CONSTRAINT "daily_action_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;