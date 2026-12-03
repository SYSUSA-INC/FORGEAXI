-- BL-STAB-15 part 2b — the charter's "Draft with ForgeAXI" and the pipeline
-- brief run as background jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'charter_draft';--> statement-breakpoint
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'pipeline_brief';
