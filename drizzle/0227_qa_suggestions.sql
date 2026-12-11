-- BL-STAB-5b — contracting officer Q&A: the AI's suggestion of what the
-- response should change because of an answer (the "Suggest changes" job,
-- run in the background), and whether a pair was read by the AI (a Q&A
-- file whose layout the rules could not read). Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'qa_suggest';
--> statement-breakpoint
ALTER TABLE "solicitation_qa" ADD COLUMN IF NOT EXISTS "suggestion" text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "solicitation_qa" ADD COLUMN IF NOT EXISTS "suggested_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "solicitation_qa" ADD COLUMN IF NOT EXISTS "read_by_ai" boolean NOT NULL DEFAULT false;
