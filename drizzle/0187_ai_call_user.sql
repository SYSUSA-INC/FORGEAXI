-- BL-AI-COST part 1 — who made each AI call (owner, 2026-12-02: "Per
-- person too"): the signed-in person of the request; NULL for scheduled
-- work (the nightly Scout, background jobs) and for calls made before this.
-- Additive, idempotent.
ALTER TABLE "ai_call_log" ADD COLUMN IF NOT EXISTS "user_id" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_call_log" ADD CONSTRAINT "ai_call_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acl_org_user_created_idx" ON "ai_call_log" USING btree ("organization_id","user_id","created_at");
