-- Issue #150 — a topic has a kind, and the kind decides which features exist.

ALTER TABLE "workspaces" ADD COLUMN "kind" text DEFAULT 'general' NOT NULL;--> statement-breakpoint

-- Backfill the topics that came from a curated pack: their domain is already
-- known, and leaving them as `general` would silently hide the vocabulary,
-- dictation and CEFR features their owners installed the pack for.
UPDATE "workspaces"
   SET "kind" = CASE "metadata"->>'packId'
     WHEN 'language-spanish-a1' THEN 'language'
     WHEN 'tech-python-foundations' THEN 'technology'
     WHEN 'art-reading-paintings' THEN 'art'
     WHEN 'science-cell-biology' THEN 'science'
     WHEN 'music-theory-basics' THEN 'music'
     ELSE "kind"
   END
 WHERE "metadata" IS NOT NULL
   AND "metadata"->>'packId' IS NOT NULL;
