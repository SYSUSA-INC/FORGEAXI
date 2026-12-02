-- BL-SCOUT-WHY — "Not for us" on a Scout find asks why (owner,
-- 2026-12-02): the reason chosen and the optional one-line note are kept
-- on the find. A find set aside before this has no reason (NULL) and is
-- read as it always was. Additive, idempotent.
ALTER TABLE "scout_candidate" ADD COLUMN IF NOT EXISTS "dismiss_reason" text;--> statement-breakpoint
ALTER TABLE "scout_candidate" ADD COLUMN IF NOT EXISTS "dismiss_note" text DEFAULT '' NOT NULL;
