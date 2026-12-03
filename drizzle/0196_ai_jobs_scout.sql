-- BL-STAB-15 part 4a — the Scout's searches and the Bid inbox's "Read the
-- bids" run as background jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'scout_run';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'inbound_email_read';
