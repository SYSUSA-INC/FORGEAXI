-- BL-STAB-8c part 1 (owner, 2026-12-11: Twilio, built off, on at
-- launch) — a person's verified mobile phone. The number in E.164, when
-- it was verified, and the one open verification: the number waiting,
-- the SHA-256 of the six-digit code sent to it and when the code stops
-- working. Nothing reads these while text messages are switched off.
-- Additive, idempotent.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "phone" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "phone_verified_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "pending_phone" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "phone_code_hash" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "phone_code_expires_at" timestamp with time zone;
