-- BL-STAB-15 part 2a — four more AI buttons run as background jobs: the
-- pursuit brief, the capability matrix's Suggest answers, the document
-- review and its questionnaire. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'opportunity_brief';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'capability_suggest';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'solicitation_review';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'solicitation_questions';
