-- BL-ACCESS-REQUEST phase 3b — documents shared with partner users
-- (docs/design/BL-ACCESS-REQUEST.md §7.2). Additive, idempotent.

-- The customer ticks "Shared with partners" on an opportunity's attachment;
-- the opportunity's partner users can then open that file from the Partner
-- workspace. Off by default: nothing already filed becomes visible.
ALTER TABLE "solicitation_document" ADD COLUMN IF NOT EXISTS "shared_with_partners" boolean DEFAULT false NOT NULL;
ALTER TABLE "solicitation" ADD COLUMN IF NOT EXISTS "shared_with_partners" boolean DEFAULT false NOT NULL;
