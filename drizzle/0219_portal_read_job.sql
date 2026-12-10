-- BL-SCOUT-PORTAL-LOGIN part 2a — a portal's sign-in runs as a background job
-- (docs/design/BL-SCOUT-PORTAL-LOGIN.md §6, §8): the job kind, and what the
-- last sign-in did (never anything of the password). Additive, idempotent.
ALTER TYPE "background_job_kind" ADD VALUE IF NOT EXISTS 'portal_read';
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "last_sign_in_at" timestamp with time zone;
-- signed_in | failed | code_asked | captcha | no_form | timeout | error
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "last_sign_in_outcome" text;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "cookies_saved_at" timestamp with time zone;
