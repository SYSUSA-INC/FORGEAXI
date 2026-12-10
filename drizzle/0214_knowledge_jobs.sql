-- BL-STAB-15 part 5b — the knowledge base's long buttons run as background
-- jobs. Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_extraction';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_embed';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_reclassify';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_embed_entries';
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'knowledge_embed_artifacts';
