-- BL-ACCESS-REQUEST phase 1 — one environment per session. The environment
-- a person chose last on the picker, shown there as "Last used". It never
-- selects an environment on its own. Additive, idempotent.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "last_organization_id" uuid;
DO $$ BEGIN
  ALTER TABLE "user" ADD CONSTRAINT "user_last_organization_id_organization_id_fk"
    FOREIGN KEY ("last_organization_id") REFERENCES "organization"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
