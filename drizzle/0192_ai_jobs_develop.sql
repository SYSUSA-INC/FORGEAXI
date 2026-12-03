-- BL-STAB-15 part 3a — a proposal's "Build outline", "Scan now" and "Mine
-- into Brain", and a review's "Summarise this round", run as background
-- jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_outline';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_scan';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_mine';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'review_summary';
