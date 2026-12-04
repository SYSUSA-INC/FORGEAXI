-- BL-EXTRACT-FIELDS — the opportunity details a document states beyond
-- its title, agency, number, NAICS, set-aside and due date (notice id,
-- link, estimated value, release and award dates, PSC, contract type,
-- place of performance, incumbent, scope summary), as read with its
-- front matter. Create's review form is filled from them. Additive,
-- idempotent.
ALTER TABLE "solicitation" ADD COLUMN IF NOT EXISTS "extracted_details" jsonb DEFAULT '{}'::jsonb NOT NULL;
