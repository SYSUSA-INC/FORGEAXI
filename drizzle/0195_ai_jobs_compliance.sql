-- BL-STAB-15 part 3d — the compliance matrix's "Run pre-flight" runs as a
-- background job. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'proposal_preflight';
