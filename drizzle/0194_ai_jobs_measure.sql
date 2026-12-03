-- BL-STAB-15 part 3c — the Outcome tab's "Run protest check", "Run AI
-- competitor analysis" and "Draft lessons" run as background jobs.
-- Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_protest';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_winner';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_lessons';
