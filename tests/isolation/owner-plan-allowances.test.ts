/**
 * Owner, 2026-12-11 (Open owner decisions 30): portals per plan "1/3/5/10",
 * partner users "2/3/6/10", an extra portal "$25 a month per extra site".
 * Migration 0225 replaces only the starting placeholders, so a number a
 * super admin already changed is kept, and running it twice changes nothing.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { subscriptionTiers, tierAddons } from "@/db/schema";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0225_owner_plan_allowances.sql"), "utf8");

async function runMigration() {
  for (const stmt of MIGRATION.replace(/^\s*--.*$/gm, "").split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) {
    await db.execute(sql.raw(stmt));
  }
}

type Q = Record<string, unknown>;
const saved = new Map<string, Q>();

async function setQuota(slug: string, key: string, n: number) {
  await db.execute(sql`UPDATE "subscription_tier" SET "quotas" = jsonb_set("quotas", ${`{${key}}`}::text[], ${String(n)}::jsonb, true) WHERE "slug" = ${slug}`);
}

async function quotas(slug: string): Promise<Q> {
  const [t] = await db.select({ q: subscriptionTiers.quotas }).from(subscriptionTiers).where(eq(subscriptionTiers.slug, slug));
  return (t?.q ?? {}) as Q;
}

describe("migration 0225 — the owner's plan allowances", () => {
  beforeAll(async () => {
    for (const slug of ["bronze", "silver", "gold", "platinum"]) saved.set(slug, await quotas(slug));
  });

  afterAll(async () => {
    for (const [slug, q] of saved) {
      await db.execute(sql`UPDATE "subscription_tier" SET "quotas" = ${JSON.stringify(q)}::jsonb WHERE "slug" = ${slug}`);
    }
  });

  it("replaces the placeholders, keeps a super admin's number, and runs twice safely", async () => {
    const placeholders: [string, number, number][] = [["bronze", 2, 5], ["silver", 5, 15], ["gold", 10, 50], ["platinum", 25, 100]];
    for (const [slug, portals, partners] of placeholders) {
      await setQuota(slug, "portalsIncluded", portals);
      await setQuota(slug, "partnerUsersIncluded", partners);
    }
    // A super admin already gave Gold 12 partner users.
    await setQuota("gold", "partnerUsersIncluded", 12);
    await db.delete(tierAddons).where(eq(tierAddons.slug, "extra-portal"));

    await runMigration();
    await runMigration();

    const got = Object.fromEntries(
      await Promise.all(["bronze", "silver", "gold", "platinum"].map(async (s) => [s, await quotas(s)] as const)),
    );
    expect([got.bronze.portalsIncluded, got.silver.portalsIncluded, got.gold.portalsIncluded, got.platinum.portalsIncluded]).toEqual([1, 3, 5, 10]);
    expect([got.bronze.partnerUsersIncluded, got.silver.partnerUsersIncluded, got.gold.partnerUsersIncluded, got.platinum.partnerUsersIncluded]).toEqual([2, 3, 12, 10]);

    const addons = await db.select().from(tierAddons).where(eq(tierAddons.slug, "extra-portal"));
    expect(addons).toHaveLength(1);
    expect(addons[0]).toMatchObject({ kind: "portals", amountPerUnit: 1, priceMonthlyCents: 2500, active: true, stripePriceId: null });
  });
});
