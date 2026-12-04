-- BL-CREATE-UPLOAD part 2 — Create → Start from a document no longer
-- reads a document on upload; "Analyze / Add to pipeline" reads it as a
-- background AI job (the BL-STAB-15 ribbon and inbox). Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'solicitation_read';
