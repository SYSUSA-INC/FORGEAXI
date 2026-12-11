-- BL-EVAL-AUTO (owner, 2026-12-02; mapping answered 2026-12-11): the
-- Qualification scorecard fills itself from the capability matrix. A score a
-- person moves away from its calculated value is kept here with the reason
-- they gave, the calculated value it replaced, who and when (convention 16;
-- the same reason is in the audit entry). Additive, idempotent.
ALTER TABLE "opportunity_evaluation" ADD COLUMN IF NOT EXISTS "manual_scores" jsonb NOT NULL DEFAULT '{}'::jsonb;
