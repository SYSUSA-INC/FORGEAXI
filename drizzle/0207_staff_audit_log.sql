-- BL-TENANT-AUDIT part 2c-2 (C-14, C-15; docs/audits/10-multi-tenant-firewall-2026-12.md):
-- a platform-wide record of what ForgeAXI staff (super admins) do and look
-- at. Until now a staff action went only into the staff member's own
-- company's audit log, and was lost (a deploy-log line at best) when the
-- staff account had no company. Every staff action and cross-company read
-- now writes a row here too. There is deliberately no organization_id and
-- no foreign key on the company it was about (target_organization_id), so
-- deleting a company keeps the record of staff having looked at, entered
-- or deleted it. Additive and idempotent.

CREATE TABLE IF NOT EXISTS "staff_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "actor_email_snapshot" text DEFAULT '' NOT NULL,
  "action" text NOT NULL,
  "resource_type" text DEFAULT '' NOT NULL,
  "resource_id" text DEFAULT '' NOT NULL,
  "target_organization_id" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "ip" text DEFAULT '' NOT NULL,
  "user_agent" text DEFAULT '' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "staff_audit_log_created_idx"
  ON "staff_audit_log" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "staff_audit_log_target_idx"
  ON "staff_audit_log" ("target_organization_id", "created_at");
