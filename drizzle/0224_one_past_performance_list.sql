-- BL-STAB-14b item 9a — one past-performance list, the Knowledge base's
-- (owner, 2026-12-10: "Knowledge base (Recommended)";
-- docs/design/BL-STAB-14b_ITEM9_PAST_PERFORMANCE.md, option A).
-- Each record typed in Settings (organization.past_performance, a JSON list of
-- {id, customer, contract, value, periodStart, periodEnd, description}) is
-- copied once into a knowledge entry of kind past_performance: title
-- "customer · contract", body the description, the fields kept in metadata
-- with source "settings" and settingsId the record's id, so an older pp:<id>
-- citation still resolves. A record already copied (same settingsId) is
-- skipped, so the statement can run again safely. The column is kept, unread.
-- Data only; no schema change.
INSERT INTO "knowledge_entry" ("organization_id", "kind", "title", "body", "tags", "metadata")
SELECT
  o.id,
  'past_performance',
  COALESCE(
    NULLIF(concat_ws(' · ', NULLIF(btrim(pp->>'customer'), ''), NULLIF(btrim(pp->>'contract'), '')), ''),
    'Past performance'
  ),
  COALESCE(pp->>'description', ''),
  ARRAY[]::text[],
  jsonb_build_object(
    'customer', COALESCE(pp->>'customer', ''),
    'contract', COALESCE(pp->>'contract', ''),
    'value', COALESCE(pp->>'value', ''),
    'periodStart', COALESCE(pp->>'periodStart', ''),
    'periodEnd', COALESCE(pp->>'periodEnd', ''),
    'source', 'settings',
    'settingsId', pp->>'id'
  )
FROM "organization" o
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.past_performance) = 'array' THEN o.past_performance ELSE '[]'::jsonb END
) AS pp
WHERE jsonb_typeof(pp) = 'object'
  AND COALESCE(pp->>'id', '') <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "knowledge_entry" k
    WHERE k.organization_id = o.id
      AND k.kind = 'past_performance'
      AND k.metadata->>'settingsId' = pp->>'id'
  );
