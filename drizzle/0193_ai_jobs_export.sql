-- BL-STAB-15 part 3b — a proposal's PDF, Word and crosswalk exports run as
-- background jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_pdf';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_docx';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_crosswalk';
