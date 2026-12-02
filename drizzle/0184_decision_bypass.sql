-- BL-NAV-DECIDE — a decision made before the earlier steps are complete
-- (owner, 2026-12-02): the steps that were missing and the justification
-- the person gave are kept with the decision. Both start empty, so every
-- existing decision reads as it did. Additive, idempotent.
ALTER TABLE "opportunity_decision" ADD COLUMN IF NOT EXISTS "bypassed_steps" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunity_decision" ADD COLUMN IF NOT EXISTS "bypass_reason" text DEFAULT '' NOT NULL;
