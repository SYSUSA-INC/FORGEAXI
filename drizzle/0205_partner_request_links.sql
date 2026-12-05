-- BL-ACCESS-REQUEST phase 4 — a partner user's colleague asks to join
-- (docs/design/BL-ACCESS-REQUEST.md §7.4). A partner user makes a request
-- link for one opportunity and their own partner company: a row with
-- status 'link', the customer's environment, and only the sha-256 of the
-- link's token. The colleague's form fills the same row (single use) and
-- it continues as a request: confirmation email, then the customer's
-- admins. Additive and idempotent.

ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "opportunity_id" uuid REFERENCES "opportunity"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Set null when the partner is taken off the opportunity: the request is then refused.
ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "partner_id" uuid REFERENCES "opportunity_partner"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "link_by_user_id" text REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "link_token_hash" text;--> statement-breakpoint
ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "link_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "access_request" ADD COLUMN IF NOT EXISTS "link_used_at" timestamp;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "access_request_link_token_uq"
  ON "access_request" ("link_token_hash") WHERE "link_token_hash" IS NOT NULL;--> statement-breakpoint
-- Open links per opportunity per partner user (at most 10).
CREATE INDEX IF NOT EXISTS "access_request_link_by_idx"
  ON "access_request" ("organization_id", "opportunity_id", "link_by_user_id", "status");
