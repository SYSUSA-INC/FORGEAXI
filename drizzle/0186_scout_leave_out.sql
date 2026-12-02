-- BL-SCOUT-WHY part 2 — Scout's leave-out settings and the suggestions an
-- admin declined (owner, 2026-12-02: "Add leave-out lists", suggest after
-- 5 repeats). NAICS codes and agencies whose SAM.gov notices are not
-- kept as finds; a switch that leaves out notices set aside for a
-- socio-economic status the company does not hold; and the suggestions
-- declined, each with the count it had then. Additive, idempotent.
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "excluded_naics" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "excluded_agencies" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "skip_ineligible_set_asides" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "suggestions_declined" jsonb DEFAULT '[]'::jsonb NOT NULL;
