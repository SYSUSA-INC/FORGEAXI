-- BL-STAB-15 part 5b-2 — the library file's "Approve all N" runs as a
-- background job. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_approve_all';
