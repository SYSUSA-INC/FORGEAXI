-- BL-TENANT-AUDIT 2026-12 part 2d-1 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md):
-- the opportunity's three child tables carry their company themselves.
-- Until now opportunity_activity, opportunity_competitor and
-- opportunity_evaluation belonged to a company only through
-- opportunity_id, so neither isolation checker saw them.
--
-- Per table: the column, backfilled from the opportunity, NOT NULL, a
-- CASCADE foreign key and an index leading with it. A trigger fills the
-- column from the opportunity when an insert leaves it empty (code from
-- the previous deployment may still be serving while this applies at
-- boot) and refuses a value that is not the opportunity's company, so a
-- child can never point at another company's opportunity. Idempotent.

CREATE OR REPLACE FUNCTION forge_org_from_opportunity() RETURNS trigger AS $$
DECLARE
  parent_org uuid;
BEGIN
  SELECT o.organization_id INTO parent_org FROM opportunity o WHERE o.id = NEW.opportunity_id;
  IF NEW.organization_id IS NULL THEN
    NEW.organization_id := parent_org;
  ELSIF parent_org IS NOT NULL AND NEW.organization_id <> parent_org THEN
    RAISE EXCEPTION 'organization_id % does not match opportunity % (organization %)', NEW.organization_id, NEW.opportunity_id, parent_org
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

-- opportunity_activity
ALTER TABLE "opportunity_activity" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "opportunity_activity" c SET "organization_id" = o."organization_id"
  FROM "opportunity" o WHERE o."id" = c."opportunity_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "opportunity_activity" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "opportunity_activity" ADD CONSTRAINT "opportunity_activity_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunity_activity_org_opportunity_idx" ON "opportunity_activity" USING btree ("organization_id","opportunity_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "opportunity_activity_org" ON "opportunity_activity";--> statement-breakpoint
CREATE TRIGGER "opportunity_activity_org" BEFORE INSERT OR UPDATE OF "organization_id", "opportunity_id" ON "opportunity_activity"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_opportunity();--> statement-breakpoint

-- opportunity_competitor
ALTER TABLE "opportunity_competitor" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "opportunity_competitor" c SET "organization_id" = o."organization_id"
  FROM "opportunity" o WHERE o."id" = c."opportunity_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "opportunity_competitor" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "opportunity_competitor" ADD CONSTRAINT "opportunity_competitor_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunity_competitor_org_opportunity_idx" ON "opportunity_competitor" USING btree ("organization_id","opportunity_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "opportunity_competitor_org" ON "opportunity_competitor";--> statement-breakpoint
CREATE TRIGGER "opportunity_competitor_org" BEFORE INSERT OR UPDATE OF "organization_id", "opportunity_id" ON "opportunity_competitor"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_opportunity();--> statement-breakpoint

-- opportunity_evaluation
ALTER TABLE "opportunity_evaluation" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "opportunity_evaluation" c SET "organization_id" = o."organization_id"
  FROM "opportunity" o WHERE o."id" = c."opportunity_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "opportunity_evaluation" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "opportunity_evaluation" ADD CONSTRAINT "opportunity_evaluation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunity_evaluation_org_opportunity_idx" ON "opportunity_evaluation" USING btree ("organization_id","opportunity_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "opportunity_evaluation_org" ON "opportunity_evaluation";--> statement-breakpoint
CREATE TRIGGER "opportunity_evaluation_org" BEFORE INSERT OR UPDATE OF "organization_id", "opportunity_id" ON "opportunity_evaluation"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_opportunity();
