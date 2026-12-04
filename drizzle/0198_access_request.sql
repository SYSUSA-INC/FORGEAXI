-- BL-ACCESS-REQUEST phase 2a — a company person asks to join
-- (docs/design/BL-ACCESS-REQUEST.md §4). A request starts `unconfirmed`
-- with no environment; only once its address is confirmed is it routed
-- by the address's domain, and `organization_id` set when exactly one
-- active environment owns that domain. The decision columns are filled
-- by phase 2b (approve / reject) and the reminder column by phase 2c.
-- Additive and idempotent.

CREATE TABLE IF NOT EXISTS "access_request" (
  "id"                   uuid       PRIMARY KEY DEFAULT gen_random_uuid(),
  "email"                text       NOT NULL,
  "email_domain"         text       NOT NULL,
  "name"                 text       NOT NULL,
  "job_title"            text       NOT NULL DEFAULT '',
  "note"                 text       NOT NULL DEFAULT '',
  "status"               text       NOT NULL DEFAULT 'unconfirmed',
  "via"                  text       NOT NULL DEFAULT 'form',
  "organization_id"      uuid       REFERENCES "organization"("id") ON DELETE CASCADE,
  "source_ip"            text       NOT NULL DEFAULT '',
  "confirmed_at"         timestamp,
  "routed_at"            timestamp,
  "reminded_at"          timestamp,
  "decided_at"           timestamp,
  "decided_by_user_id"   text       REFERENCES "user"("id") ON DELETE SET NULL,
  "decision_reason"      text       NOT NULL DEFAULT '',
  "created_at"           timestamp  NOT NULL DEFAULT now(),
  "updated_at"           timestamp  NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "access_request_org_status_idx"
  ON "access_request" ("organization_id", "status", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_request_email_created_idx"
  ON "access_request" ("email", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_request_status_created_idx"
  ON "access_request" ("status", "created_at");--> statement-breakpoint

-- One open request per address per environment (design §4.4).
CREATE UNIQUE INDEX IF NOT EXISTS "access_request_open_uq"
  ON "access_request" ("organization_id", "email") WHERE "status" = 'open';
