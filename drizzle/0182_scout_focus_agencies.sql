-- BL-SCOUT-AGENCY — a company chooses the agencies it wants finds from
-- (owner, 2026-12-01: "allow customers to choose which agencies they want
-- to receive opportunities from"). focus_agencies holds the names as the
-- company typed them; agency_mode is "prefer" (a focus agency's notices
-- score higher) or "only" (other agencies' notices are left out of the
-- scout's finds). Both default to today's behaviour. Additive, idempotent.
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "focus_agencies" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "scout_profile" ADD COLUMN IF NOT EXISTS "agency_mode" text DEFAULT 'prefer' NOT NULL;
