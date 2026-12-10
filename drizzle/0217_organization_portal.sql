-- BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals (docs/design/BL-SCOUT-PORTAL-LOGIN.md §4, §5, §8).
-- The procurement portals a company holds accounts on, with the username and
-- password encrypted by secret-box (purpose portal_credential, bound to the
-- company and the portal's id; the key stays in FORGE_SECRET_KEYS, never here).
-- Nothing reads a portal yet (phase 2). Additive, idempotent.

CREATE TABLE IF NOT EXISTS "organization_portal" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  -- state | osdbu | local | university | other
  "kind" text DEFAULT 'other' NOT NULL,
  "sign_in_url" text NOT NULL,
  "host" text NOT NULL,
  -- ready | waiting_code | needs_attention | manual | paused | refused
  "status" text DEFAULT 'ready' NOT NULL,
  "status_detail" text DEFAULT '' NOT NULL,
  -- What the site's robots.txt says about automated reading: allowed | forbidden | unknown
  "robots_finding" text DEFAULT 'unknown' NOT NULL,
  "robots_detail" text DEFAULT '' NOT NULL,
  "robots_checked_at" timestamp with time zone,
  -- Ciphertexts only ("fsb1.<kid>.…"); null once the portal is removed.
  "username_ciphertext" text,
  "password_ciphertext" text,
  "cookies_ciphertext" text,
  "key_id" varchar(16),
  -- The username's first two characters, shown to admins as "ab••••".
  "username_hint" varchar(8) DEFAULT '' NOT NULL,
  "credential_set_at" timestamp with time zone,
  "credential_set_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  -- The admin's confirmation (decision 1), with the exact sentence they ticked.
  "terms_confirmed_at" timestamp with time zone NOT NULL,
  "terms_confirmed_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "terms_sentence" text NOT NULL,
  "last_read_at" timestamp with time zone,
  "last_read_finds" integer,
  "paused_at" timestamp with time zone,
  "removed_at" timestamp with time zone,
  "removed_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "organization_portal_org_idx"
  ON "organization_portal" ("organization_id", "removed_at");
-- One live portal per sign-in address per company.
CREATE UNIQUE INDEX IF NOT EXISTS "organization_portal_live_url_uq"
  ON "organization_portal" ("organization_id", lower("sign_in_url"))
  WHERE "removed_at" IS NULL;

-- Portals included on each plan (decision 6: "each plan should have some
-- allowance"). Like partner users, a missing key or 0 means NONE, never
-- unlimited. Starting values for the owner to change on the plans screen;
-- custom plans 0 until a super admin sets them.
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '0'::jsonb, true)
  WHERE NOT ("quotas" ? 'portalsIncluded');
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '2'::jsonb, true)
  WHERE "slug" = 'bronze' AND ("quotas"->>'portalsIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '5'::jsonb, true)
  WHERE "slug" = 'silver' AND ("quotas"->>'portalsIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '10'::jsonb, true)
  WHERE "slug" = 'gold' AND ("quotas"->>'portalsIncluded')::int = 0;
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '25'::jsonb, true)
  WHERE "slug" = 'platinum' AND ("quotas"->>'portalsIncluded')::int = 0;
