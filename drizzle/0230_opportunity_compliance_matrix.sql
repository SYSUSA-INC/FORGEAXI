-- BL-COMPLIANCE-OPP (owner, 2026-12-02) — the opportunity's compliance
-- matrix: what the submission must contain or obey to be accepted.
--
-- opportunity_compliance_matrix: one row per opportunity, the same shape
-- as opportunity_capability_matrix. `items` are the rows; `answers` are
-- given before the decision (Can meet / Cannot meet / N/A); `suggestions`
-- are ForgeAXI's, and never count until a person confirms one;
-- `final_answers` are given at red review (Met / Not met).
--
-- Additive and idempotent: it changes and deletes nothing, and running
-- it twice is harmless.

CREATE TABLE IF NOT EXISTS "opportunity_compliance_matrix" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id"  uuid NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "opportunity_id"   uuid NOT NULL REFERENCES "opportunity"("id") ON DELETE CASCADE,
  "parse_version"    text NOT NULL DEFAULT '',
  "items"            jsonb NOT NULL DEFAULT '[]'::jsonb,
  "answers"          jsonb NOT NULL DEFAULT '{}'::jsonb,
  "suggestions"      jsonb NOT NULL DEFAULT '{}'::jsonb,
  "final_answers"    jsonb NOT NULL DEFAULT '{}'::jsonb,
  "row_comments"     jsonb NOT NULL DEFAULT '{}'::jsonb,
  "built_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "built_at"         timestamp,
  "created_at"       timestamp NOT NULL DEFAULT now(),
  "updated_at"       timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunity_compliance_matrix_org_idx" ON "opportunity_compliance_matrix" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "opportunity_compliance_matrix_opp_uidx" ON "opportunity_compliance_matrix" ("opportunity_id");
