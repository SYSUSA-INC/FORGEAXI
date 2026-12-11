-- BL-STAB-14b item 6 — one keyword list (docs/design/BL-STAB-14_OLDER_FUNCTIONALITY.md, item 6).
-- Settings' "Keywords used to match opportunities" (organization.search_keywords)
-- matched nothing: only the company model read it. From now on Settings shows the
-- Scout's keywords (scout_profile.keywords) and the company model reads those.
-- Copied once: each company's Settings words are added after its Scout keywords,
-- trimmed to 60 characters, case-insensitive duplicates dropped, up to the Scout's
-- limit of 10. A company with no Scout profile row gets one; that changes nothing
-- for the nightly Scout, which already treats a missing row as on. The Settings
-- column is kept, unread, so words beyond the limit are not deleted.
-- Data only; no schema change.
WITH words AS (
  SELECT sp.organization_id AS org_id, k.word AS word, 0 AS src, k.ord AS ord
  FROM "scout_profile" sp, unnest(sp.keywords) WITH ORDINALITY AS k(word, ord)
  UNION ALL
  SELECT o.id AS org_id, left(btrim(k.word), 60) AS word, 1 AS src, k.ord AS ord
  FROM "organization" o, unnest(o.search_keywords) WITH ORDINALITY AS k(word, ord)
  WHERE btrim(k.word) <> ''
),
firsts AS (
  SELECT DISTINCT ON (org_id, lower(word)) org_id, word, src, ord
  FROM words
  ORDER BY org_id, lower(word), src, ord
),
ranked AS (
  SELECT org_id, word, row_number() OVER (PARTITION BY org_id ORDER BY src, ord) AS rn
  FROM firsts
),
merged AS (
  SELECT org_id, array_agg(word ORDER BY rn) AS keywords
  FROM ranked
  WHERE rn <= 10
  GROUP BY org_id
)
INSERT INTO "scout_profile" ("organization_id", "keywords")
SELECT m.org_id, m.keywords
FROM merged m
WHERE EXISTS (
  SELECT 1 FROM "organization" o
  WHERE o.id = m.org_id AND cardinality(o.search_keywords) > 0
)
ON CONFLICT ("organization_id") DO UPDATE SET "keywords" = EXCLUDED."keywords", "updated_at" = now();
