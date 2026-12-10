-- BL-STAB-15 part 5c — Settings' "Build the model" (company model) and
-- AI Engine's "Run eval" run as background jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'company_model_build';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'golden_eval';
