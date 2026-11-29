-- Issue #135 — per-conversation model and reasoning effort.
--
-- Null means "follow the instance setting", so an existing conversation keeps
-- tracking a later change to the default until someone picks a model or an
-- effort explicitly.

ALTER TABLE "conversations" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "reasoning_effort" text;
