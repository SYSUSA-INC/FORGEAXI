-- BL-ACCESS-REQUEST phase 3a — partner users (docs/design/BL-ACCESS-REQUEST.md §7.1 to §7.3).
-- Additive, idempotent.

-- A partner user is a membership in the customer's environment with this role.
-- Every existing screen and action refuses it (deny by default in the auth gates).
ALTER TYPE "role" ADD VALUE IF NOT EXISTS 'partner';

-- One row per person per opportunity. `requested` waits for an admin (a teammate
-- asked, owner 2026-12-04); `active` is a grant; `rejected` and `revoked` are closed.
-- The grant is matched by the person's email, so it holds from invitation to
-- first sign-in; `user_id` is filled once the person has an account.
CREATE TABLE IF NOT EXISTS "opportunity_partner_member" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "opportunity_id" uuid NOT NULL REFERENCES "opportunity"("id") ON DELETE CASCADE,
  "partner_id" uuid NOT NULL REFERENCES "opportunity_partner"("id") ON DELETE CASCADE,
  "email" text NOT NULL,
  "name" text DEFAULT '' NOT NULL,
  "user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "status" text DEFAULT 'requested' NOT NULL,
  "requested_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "granted_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "granted_at" timestamp with time zone,
  "decided_reason" text DEFAULT '' NOT NULL,
  "revoked_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "opportunity_partner_member_org_idx"
  ON "opportunity_partner_member" ("organization_id", "opportunity_id", "status");
CREATE INDEX IF NOT EXISTS "opportunity_partner_member_email_idx"
  ON "opportunity_partner_member" ("organization_id", "email", "status");
-- At most one live row (requested or active) per person per opportunity.
CREATE UNIQUE INDEX IF NOT EXISTS "opportunity_partner_member_live_uq"
  ON "opportunity_partner_member" ("opportunity_id", "email")
  WHERE "status" IN ('requested', 'active');

-- Partner users included on each plan (owner 2026-12-04: "an allowable quota for each
-- package, not a free one"; a super admin adjusts it per customer). Like web searches,
-- a missing key or 0 means NONE, never unlimited. Starting values match the team seats;
-- Platinum (unlimited seats) 100; custom 0 until a super admin sets it.
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '0'::jsonb, true)
  WHERE NOT ("quotas" ? 'partnerUsersIncluded');
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '5'::jsonb, true)
  WHERE "slug" = 'bronze' AND ("quotas"->>'partnerUsersIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '15'::jsonb, true)
  WHERE "slug" = 'silver' AND ("quotas"->>'partnerUsersIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '50'::jsonb, true)
  WHERE "slug" = 'gold' AND ("quotas"->>'partnerUsersIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '100'::jsonb, true)
  WHERE "slug" = 'platinum' AND ("quotas"->>'partnerUsersIncluded')::int = 0;
