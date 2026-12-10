-- BL-SCOUT-PORTAL-LOGIN part 2b — reading a signed-in portal's list of open
-- opportunities into Scout (docs/design/BL-SCOUT-PORTAL-LOGIN.md §6, §8, §9).
-- Additive, idempotent.
ALTER TYPE "scout_candidate_source" ADD VALUE IF NOT EXISTS 'portal_login';
-- The portal a find was read from; a removed portal's row stays, so this rarely clears.
ALTER TABLE "scout_candidate" ADD COLUMN IF NOT EXISTS "portal_id" uuid REFERENCES "organization_portal"("id") ON DELETE SET NULL;
-- The page that lists the portal's open opportunities: found by the AI on the
-- first read (then followed without it), or pasted once by an admin.
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "list_url" text;
-- found | admin
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "list_url_source" text;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "list_url_set_at" timestamp with time zone;
