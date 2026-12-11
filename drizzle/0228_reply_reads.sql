-- Decision 3 (owner, 2026-12-11) — unread replies per person.
--
-- inbound_email_read: one row per (reply, person) once that person has
-- opened the reply on the opportunity's Deliver tab. A reply with no
-- row for a person is unread for them; the Delivered list counts those.
--
-- The replies already filed when this ships start as read for everyone
-- who is a member today, so nobody opens the list to a pile of old
-- "unread" replies. Idempotent and additive.

CREATE TABLE IF NOT EXISTS "inbound_email_read" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id"  uuid NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "inbound_email_id" uuid NOT NULL REFERENCES "inbound_email"("id") ON DELETE CASCADE,
  "user_id"          text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "read_at"          timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "inbound_email_read_email_user_idx" ON "inbound_email_read" ("inbound_email_id", "user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inbound_email_read_org_user_idx" ON "inbound_email_read" ("organization_id", "user_id");--> statement-breakpoint
INSERT INTO "inbound_email_read" ("organization_id", "inbound_email_id", "user_id")
SELECT e."organization_id", e."id", m."user_id"
FROM "inbound_email" e
JOIN "membership" m ON m."organization_id" = e."organization_id"
WHERE e."kind" = 'proposal_reply'
ON CONFLICT ("inbound_email_id", "user_id") DO NOTHING;
