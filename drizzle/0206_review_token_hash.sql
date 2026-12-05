-- BL-TENANT-AUDIT part 2a-2 (R-8, docs/audits/10-multi-tenant-firewall-2026-12.md):
-- a review link's token was stored as is, so anyone who could read the
-- table could open every live review page. From now on only its sha-256
-- (hex) is stored; this hashes the tokens already there, so links already
-- sent keep working (the page hashes the token in the link the same way).
-- Idempotent: a raw token is 32 base64url characters and never 64 hex
-- digits, so a hashed row is left alone on a second run.

UPDATE "opportunity_review_request"
SET "token" = encode(sha256(convert_to("token", 'UTF8')), 'hex')
WHERE "token" !~ '^[0-9a-f]{64}$';
