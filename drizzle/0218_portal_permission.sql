-- BL-SCOUT-PORTAL-LOGIN part 1b — a portal's written permission (design §4 step 5,
-- decision 1): when its site forbids automated reading, an admin files the
-- portal's written permission (uploaded to storage with uploadFile(), filed by
-- its upload id) and the portal is no longer Refused. Additive, idempotent.
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "permission_storage_key" text;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "permission_file_name" text;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "permission_upload_id" uuid;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "permission_uploaded_at" timestamp with time zone;
ALTER TABLE "organization_portal" ADD COLUMN IF NOT EXISTS "permission_uploaded_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL;
