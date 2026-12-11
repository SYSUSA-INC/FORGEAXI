-- Owner, 2026-12-11 (session FORGE AXI 77, Open owner decisions 30): the
-- procurement portals each plan includes, "1/3/5/10", the partner users each
-- plan includes, "2/3/6/10", and one extra portal through the Extra portals
-- add-on at "$25 a month per extra site". A value a super admin has already
-- changed on the plans screen (anything but the starting placeholder) is left
-- alone. The add-on starts with no Stripe price: a platform admin grants it,
-- or attaches a Stripe price on the add-on catalogue screen to sell it by card.
-- Data only; no schema change.
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '1'::jsonb, true)
  WHERE "slug" = 'bronze' AND ("quotas"->>'portalsIncluded')::int = 2;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '3'::jsonb, true)
  WHERE "slug" = 'silver' AND ("quotas"->>'portalsIncluded')::int = 5;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '5'::jsonb, true)
  WHERE "slug" = 'gold' AND ("quotas"->>'portalsIncluded')::int = 10;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{portalsIncluded}', '10'::jsonb, true)
  WHERE "slug" = 'platinum' AND ("quotas"->>'portalsIncluded')::int = 25;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '2'::jsonb, true)
  WHERE "slug" = 'bronze' AND ("quotas"->>'partnerUsersIncluded')::int = 5;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '3'::jsonb, true)
  WHERE "slug" = 'silver' AND ("quotas"->>'partnerUsersIncluded')::int = 15;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '6'::jsonb, true)
  WHERE "slug" = 'gold' AND ("quotas"->>'partnerUsersIncluded')::int = 50;
--> statement-breakpoint
UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", '{partnerUsersIncluded}', '10'::jsonb, true)
  WHERE "slug" = 'platinum' AND ("quotas"->>'partnerUsersIncluded')::int = 100;
--> statement-breakpoint
INSERT INTO "tier_addon" ("slug", "name", "description", "kind", "amount_per_unit", "price_monthly_cents", "sort_order", "active")
VALUES ('extra-portal', 'Extra portal', 'One more procurement portal ForgeAXI signs in to and reads each night, on top of the plan''s.', 'portals', 1, 2500, 40, true)
ON CONFLICT ("slug") DO NOTHING;
