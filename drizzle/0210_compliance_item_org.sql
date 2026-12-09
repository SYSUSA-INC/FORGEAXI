-- BL-TENANT-AUDIT 2026-12 part 2d-3 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md):
-- compliance_item carries its company itself. Until now it belonged to a
-- company only through proposal_id, so neither isolation checker saw it.
--
-- The column, backfilled from the proposal, NOT NULL, a CASCADE foreign
-- key and an index leading with it. The trigger function
-- forge_org_from_proposal() (migration 0209) fills the column from the
-- proposal when an insert leaves it empty (code from the previous
-- deployment may still be serving while this applies at boot) and refuses
-- a value that is not the proposal's company. Idempotent.

ALTER TABLE "compliance_item" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "compliance_item" c SET "organization_id" = p."organization_id"
  FROM "proposal" p WHERE p."id" = c."proposal_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "compliance_item" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "compliance_item" ADD CONSTRAINT "compliance_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "compliance_item_org_proposal_idx" ON "compliance_item" USING btree ("organization_id","proposal_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "compliance_item_org" ON "compliance_item";--> statement-breakpoint
CREATE TRIGGER "compliance_item_org" BEFORE INSERT OR UPDATE OF "organization_id", "proposal_id" ON "compliance_item"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_proposal();
