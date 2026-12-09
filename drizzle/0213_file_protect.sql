-- BL-FILE-ACCESS part 2a — protected companion documents
-- (docs/design/BL-FILE-ACCESS.md §5). Only a companion document can be
-- protected (owner, 2026-12-09: the main solicitation, the RFP, never
-- is). A protected document opens for admins, the pricing role, the
-- opportunity's team leads and the people named in `file_access_grant`.
-- Every pricing document is protected now and from here on. Additive
-- and idempotent.

ALTER TABLE "solicitation_document" ADD COLUMN IF NOT EXISTS "protected" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "solicitation_document" ADD COLUMN IF NOT EXISTS "protected_at" timestamptz;--> statement-breakpoint
ALTER TABLE "solicitation_document" ADD COLUMN IF NOT EXISTS "protected_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "file_access_grant" (
  "organization_id"    uuid        NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "file_kind"          text        NOT NULL,
  "file_id"            uuid        NOT NULL,
  "user_id"            text        NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "granted_by_user_id" text        REFERENCES "user"("id") ON DELETE SET NULL,
  "granted_at"         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("file_kind", "file_id", "user_id")
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "file_access_grant_org_file_idx"
  ON "file_access_grant" ("organization_id", "file_kind", "file_id");--> statement-breakpoint

-- Backfill: every pricing document is protected, by no one in particular
-- (design §5.1), and unshared from partners in the same statement (§5.4).
UPDATE "solicitation_document"
   SET "protected" = true, "protected_at" = now(), "shared_with_partners" = false
 WHERE "document_type" = 'pricing' AND "protected" = false;--> statement-breakpoint

-- An open share request on a now-protected file is withdrawn (§5.4).
UPDATE "file_share_request" r
   SET "status" = 'withdrawn', "decided_at" = now(), "updated_at" = now()
  FROM "solicitation_document" d
 WHERE r."file_kind" = 'document' AND r."file_id" = d."id"
   AND r."organization_id" = d."organization_id"
   AND r."status" = 'open' AND d."protected" = true;
