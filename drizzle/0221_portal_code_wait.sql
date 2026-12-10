-- BL-SCOUT-PORTAL-LOGIN part 3b — one-time codes (docs/design/BL-SCOUT-PORTAL-LOGIN.md §7).
-- When a portal asks for a code, its browser on Browserless is kept open up to
-- 10 minutes while an admin types the code. Kept here: where to reach that
-- browser (encrypted with the portal's purpose and subject), when the wait
-- began and ends, and what the sign-in was for. Never the code. Additive, idempotent.
ALTER TYPE "notification_kind" ADD VALUE IF NOT EXISTS 'portal_code';
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "code_browser_ciphertext" text;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "code_asked_at" timestamp with time zone;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "code_expires_at" timestamp with time zone;
-- test | read
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "code_mode" text;
