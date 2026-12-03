-- BL-AI-COST part 3 — warnings to a company's admins at 80% and 100% of
-- its monthly AI limit (owner, 2026-12-02: "Company admins, inbox+email"),
-- once a month per threshold: one ai_usage_alert row per company, month,
-- measure and threshold, claimed before sending; and the inbox kind.
-- Additive, idempotent.
CREATE TABLE IF NOT EXISTS "ai_usage_alert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"period" varchar(7) NOT NULL,
	"metric" varchar(16) NOT NULL,
	"threshold" integer NOT NULL,
	"used" bigint DEFAULT 0 NOT NULL,
	"cap" bigint DEFAULT 0 NOT NULL,
	"recipients" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_usage_alert" ADD CONSTRAINT "ai_usage_alert_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_alert_once_uidx" ON "ai_usage_alert" USING btree ("organization_id","period","metric","threshold");--> statement-breakpoint
ALTER TYPE "notification_kind" ADD VALUE IF NOT EXISTS 'ai_usage_threshold';
