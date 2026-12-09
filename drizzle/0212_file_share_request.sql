-- BL-FILE-ACCESS part 1 — a proposal writer's "Shared with partners"
-- becomes a request that a team lead of the opportunity approves, or
-- rejects with a reason (docs/design/BL-FILE-ACCESS.md §4). One open
-- request per file. The notification kind tells the leads. Additive
-- and idempotent.

CREATE TABLE IF NOT EXISTS "file_share_request" (
  "id"                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id"      uuid        NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "opportunity_id"       uuid        NOT NULL REFERENCES "opportunity"("id") ON DELETE CASCADE,
  "file_kind"            text        NOT NULL,
  "file_id"              uuid        NOT NULL,
  "requested_by_user_id" text        REFERENCES "user"("id") ON DELETE SET NULL,
  "note"                 text        NOT NULL DEFAULT '',
  "status"               text        NOT NULL DEFAULT 'open',
  "decided_by_user_id"   text        REFERENCES "user"("id") ON DELETE SET NULL,
  "decided_at"           timestamp,
  "decision_reason"      text        NOT NULL DEFAULT '',
  "created_at"           timestamp   NOT NULL DEFAULT now(),
  "updated_at"           timestamp   NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "file_share_request_org_opp_idx"
  ON "file_share_request" ("organization_id", "opportunity_id", "status");--> statement-breakpoint

-- One open request per file (design §4.2).
CREATE UNIQUE INDEX IF NOT EXISTS "file_share_request_open_uq"
  ON "file_share_request" ("organization_id", "file_kind", "file_id") WHERE "status" = 'open';--> statement-breakpoint

ALTER TYPE "notification_kind" ADD VALUE IF NOT EXISTS 'file_share_request';
