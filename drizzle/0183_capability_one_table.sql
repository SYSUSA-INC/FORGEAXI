-- BL-STAB-13d — the capability matrix as one table (owner, 2026-12-01):
-- a column for the company and one per partner, and a Comments column.
-- answers_entered_by records which of a partner's answers one of our own
-- people entered on its behalf (by question id: who and when);
-- row_comments holds the Comments column (by question id). Both start
-- empty, so every existing matrix reads as it did. Additive, idempotent.
ALTER TABLE "opportunity_partner" ADD COLUMN IF NOT EXISTS "answers_entered_by" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunity_capability_matrix" ADD COLUMN IF NOT EXISTS "row_comments" jsonb DEFAULT '{}'::jsonb NOT NULL;
