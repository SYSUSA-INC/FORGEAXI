-- BL-WIN-MAP — each opportunity's market and US state (owner, 2026-12-05), so the
-- Dashboard can show where a company bids and wins. Additive, idempotent.

-- One of federal, state, local, k12, higher_ed, commercial, other; '' until a person
-- (or a document read) sets it: until then ForgeAXI shows its guess from the source,
-- the agency and the place of performance (src/lib/opportunity-market.ts).
ALTER TABLE "opportunity" ADD COLUMN IF NOT EXISTS "market" text DEFAULT '' NOT NULL;
-- A two-letter state code ('DC', 'PR' included), or ''.
ALTER TABLE "opportunity" ADD COLUMN IF NOT EXISTS "market_state" text DEFAULT '' NOT NULL;
