-- BL-TENANT-AUDIT 2026-12 part 2d-2 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md):
-- the five review tables carry their company themselves. Until now
-- proposal_review belonged to a company only through proposal_id, and
-- its four children (assignment, comment, section assignment, checklist
-- item) only through review_id, so neither isolation checker saw them.
--
-- Per table: the column, backfilled from the parent (proposal_review is
-- filled first, from the proposal; the four children then from it), NOT
-- NULL, a CASCADE foreign key and an index leading with it. A trigger
-- fills the column from the parent when an insert leaves it empty (code
-- from the previous deployment may still be serving while this applies at
-- boot) and refuses a value that is not the parent's company, so a row can
-- never point at another company's proposal or review. Idempotent.

CREATE OR REPLACE FUNCTION forge_org_from_proposal() RETURNS trigger AS $$
DECLARE
  parent_org uuid;
BEGIN
  SELECT p.organization_id INTO parent_org FROM proposal p WHERE p.id = NEW.proposal_id;
  IF NEW.organization_id IS NULL THEN
    NEW.organization_id := parent_org;
  ELSIF parent_org IS NOT NULL AND NEW.organization_id <> parent_org THEN
    RAISE EXCEPTION 'organization_id % does not match proposal % (organization %)', NEW.organization_id, NEW.proposal_id, parent_org
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

CREATE OR REPLACE FUNCTION forge_org_from_review() RETURNS trigger AS $$
DECLARE
  parent_org uuid;
BEGIN
  SELECT p.organization_id INTO parent_org FROM proposal_review p WHERE p.id = NEW.review_id;
  IF NEW.organization_id IS NULL THEN
    NEW.organization_id := parent_org;
  ELSIF parent_org IS NOT NULL AND NEW.organization_id <> parent_org THEN
    RAISE EXCEPTION 'organization_id % does not match proposal_review % (organization %)', NEW.organization_id, NEW.review_id, parent_org
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

-- proposal_review
ALTER TABLE "proposal_review" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "proposal_review" c SET "organization_id" = p."organization_id"
  FROM "proposal" p WHERE p."id" = c."proposal_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "proposal_review" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "proposal_review" ADD CONSTRAINT "proposal_review_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_review_org_proposal_idx" ON "proposal_review" USING btree ("organization_id","proposal_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "proposal_review_org" ON "proposal_review";--> statement-breakpoint
CREATE TRIGGER "proposal_review_org" BEFORE INSERT OR UPDATE OF "organization_id", "proposal_id" ON "proposal_review"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_proposal();--> statement-breakpoint

-- proposal_review_assignment
ALTER TABLE "proposal_review_assignment" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "proposal_review_assignment" c SET "organization_id" = p."organization_id"
  FROM "proposal_review" p WHERE p."id" = c."review_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "proposal_review_assignment" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "proposal_review_assignment" ADD CONSTRAINT "proposal_review_assignment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_review_assignment_org_review_idx" ON "proposal_review_assignment" USING btree ("organization_id","review_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "proposal_review_assignment_org" ON "proposal_review_assignment";--> statement-breakpoint
CREATE TRIGGER "proposal_review_assignment_org" BEFORE INSERT OR UPDATE OF "organization_id", "review_id" ON "proposal_review_assignment"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_review();--> statement-breakpoint

-- proposal_review_comment
ALTER TABLE "proposal_review_comment" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "proposal_review_comment" c SET "organization_id" = p."organization_id"
  FROM "proposal_review" p WHERE p."id" = c."review_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "proposal_review_comment" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "proposal_review_comment" ADD CONSTRAINT "proposal_review_comment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_review_comment_org_review_idx" ON "proposal_review_comment" USING btree ("organization_id","review_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "proposal_review_comment_org" ON "proposal_review_comment";--> statement-breakpoint
CREATE TRIGGER "proposal_review_comment_org" BEFORE INSERT OR UPDATE OF "organization_id", "review_id" ON "proposal_review_comment"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_review();--> statement-breakpoint

-- proposal_review_section_assignment
ALTER TABLE "proposal_review_section_assignment" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "proposal_review_section_assignment" c SET "organization_id" = p."organization_id"
  FROM "proposal_review" p WHERE p."id" = c."review_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "proposal_review_section_assignment" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "proposal_review_section_assignment" ADD CONSTRAINT "proposal_review_section_assignment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_review_section_assignment_org_review_idx" ON "proposal_review_section_assignment" USING btree ("organization_id","review_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "proposal_review_section_assignment_org" ON "proposal_review_section_assignment";--> statement-breakpoint
CREATE TRIGGER "proposal_review_section_assignment_org" BEFORE INSERT OR UPDATE OF "organization_id", "review_id" ON "proposal_review_section_assignment"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_review();--> statement-breakpoint

-- proposal_review_checklist_item
ALTER TABLE "proposal_review_checklist_item" ADD COLUMN IF NOT EXISTS "organization_id" uuid;--> statement-breakpoint
UPDATE "proposal_review_checklist_item" c SET "organization_id" = p."organization_id"
  FROM "proposal_review" p WHERE p."id" = c."review_id" AND c."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "proposal_review_checklist_item" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "proposal_review_checklist_item" ADD CONSTRAINT "proposal_review_checklist_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposal_review_checklist_item_org_review_idx" ON "proposal_review_checklist_item" USING btree ("organization_id","review_id");--> statement-breakpoint
DROP TRIGGER IF EXISTS "proposal_review_checklist_item_org" ON "proposal_review_checklist_item";--> statement-breakpoint
CREATE TRIGGER "proposal_review_checklist_item_org" BEFORE INSERT OR UPDATE OF "organization_id", "review_id" ON "proposal_review_checklist_item"
  FOR EACH ROW EXECUTE FUNCTION forge_org_from_review();
