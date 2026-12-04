-- BL-ACCESS-REQUEST phase 2b — the inbox kind that tells an environment's
-- admins a person asked to join (docs/design/BL-ACCESS-REQUEST.md §5.1).
-- Additive, idempotent.
ALTER TYPE "notification_kind" ADD VALUE IF NOT EXISTS 'access_request';
