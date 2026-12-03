-- BL-STAB-15 part 1 — AI work runs in the background (owner, 2026-12-01:
-- "Things should be able to run in the background while I am doing other
-- things, and a banner should pop up like a ribbon on top of the page when
-- they are completed"). Two job kinds for the work a person starts, what
-- the ribbon says and when it was seen, and the inbox kind. Additive,
-- idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'opportunity_analysis';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'capability_matrix_build';--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE IF NOT EXISTS 'ai_job_finished';--> statement-breakpoint
ALTER TABLE "background_job" ADD COLUMN IF NOT EXISTS "result" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "background_job" ADD COLUMN IF NOT EXISTS "seen_at" timestamp with time zone;
