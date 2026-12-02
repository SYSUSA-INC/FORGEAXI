/**
 * BL-AI-COST part 2 — the gateway refuses past a company admin's monthly
 * request cap per person and per feature, logs the refusal as
 * quota_refused, and tells the person which limit it was. Against
 * Postgres; the provider is a counting stub and the signed-in person is
 * mocked.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq } from "drizzle-orm";

let sessionUserId: string | null = null;
vi.mock("@/lib/auth-helpers", () => ({
  getSessionUser: async () => (sessionUserId ? { id: sessionUserId } : null),
}));

import { db } from "@/db";
import { aiCallLogs } from "@/db/schema";
import { completeForTenant, __setCompleteImplForTest } from "@/lib/ai";
import { setAiCaps } from "@/lib/ai-engine-control";
import { countMonthRequests } from "@/lib/ai-telemetry";
import { QuotaExceededError } from "@/lib/subscription-gates";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

function call(organizationId: string, feature: "section_chat" | "section_draft" = "section_chat") {
  return completeForTenant({ organizationId, feature, system: "x", messages: [{ role: "user", content: "y" }] });
}

describe("BL-AI-COST part 2 — person and feature caps at the gateway", () => {
  let fx: TwoTenantFixture;
  let tier: { cleanup: () => Promise<void> };
  let providerCalls = 0;
  const tag = Date.now().toString(36);

  beforeEach(async () => {
    fx = await createTwoTenants("ai-caps");
    tier = await createTierAndSubscribe({
      organizationId: fx.orgA.organizationId,
      slug: `caps-${tag}-${Math.random().toString(36).slice(2, 6)}`,
      name: "Caps",
      quotas: { aiTokensPerMonth: 0, aiRequestsPerMonth: 0 },
    });
    providerCalls = 0;
    sessionUserId = null;
    __setCompleteImplForTest(async () => {
      providerCalls += 1;
      return { text: "ok", provider: "stub" as const, model: "test-mock", inputTokens: 1, outputTokens: 1, stubbed: false };
    });
  });

  afterEach(async () => {
    __setCompleteImplForTest(null);
    sessionUserId = null;
    await tier.cleanup();
    await fx.cleanup();
  });

  it("a person's cap refuses their next request with a plain message; scheduled work carries on", async () => {
    const org = fx.orgA.organizationId;
    const actor = { userId: fx.orgA.userId };
    expect((await setAiCaps({ organizationId: org, caps: { people: { [fx.orgA.userId]: 2 } }, actor })).ok).toBe(true);

    sessionUserId = fx.orgA.userId;
    await call(org);
    await call(org, "section_draft");
    const refused = await call(org).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(QuotaExceededError);
    expect((refused as Error).message).toMatch(/^You have used your 2 AI requests for \w+, the monthly limit your company admin set for you\. It resets on 1 \w+/);
    expect(providerCalls).toBe(2);

    // No person (the nightly Scout, a worker): a person cap never applies.
    sessionUserId = null;
    await call(org);
    expect(providerCalls).toBe(3);

    const rows = await db.select().from(aiCallLogs).where(eq(aiCallLogs.organizationId, org)).orderBy(asc(aiCallLogs.createdAt));
    expect(rows.map((r) => r.status)).toEqual(["ok", "ok", "quota_refused", "ok"]);
    expect(rows[2]!.userId).toBe(fx.orgA.userId);
    expect(rows[2]!.error).toContain("person cap 2");
    // The refused row does not count against the cap.
    expect(await countMonthRequests({ organizationId: org, userId: fx.orgA.userId, feature: "section_chat" })).toEqual({ person: 2, feature: 2 });
  });

  it("the cap for everyone applies when a person has none, and a person's own cap replaces it", async () => {
    const org = fx.orgA.organizationId;
    const actor = { userId: fx.orgA.userId };
    await setAiCaps({ organizationId: org, caps: { everyone: 1, people: { [fx.orgA.userId]: 3 } }, actor });
    sessionUserId = fx.orgA.userId;
    await call(org);
    await call(org);
    await call(org);
    await expect(call(org)).rejects.toBeInstanceOf(QuotaExceededError);

    await setAiCaps({ organizationId: org, caps: { everyone: 1 }, actor });
    await expect(call(org)).rejects.toBeInstanceOf(QuotaExceededError);
    expect(providerCalls).toBe(3);
  });

  it("a feature cap covers everyone's calls of that feature, scheduled work included, and no other feature", async () => {
    const org = fx.orgA.organizationId;
    await setAiCaps({ organizationId: org, caps: { features: { section_chat: 1 } }, actor: { userId: fx.orgA.userId } });
    await call(org);
    const refused = await call(org).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(QuotaExceededError);
    expect((refused as Error).message).toContain("has used its 1 AI requests for");
    sessionUserId = fx.orgA.userId;
    await expect(call(org)).rejects.toBeInstanceOf(QuotaExceededError);
    await call(org, "section_draft");
    expect(providerCalls).toBe(2);
  });

  it("caps are per company: the other company's calls neither count nor are refused", async () => {
    const orgA = fx.orgA.organizationId;
    await setAiCaps({ organizationId: orgA, caps: { features: { section_chat: 1 } }, actor: { userId: fx.orgA.userId } });
    const tierB = await createTierAndSubscribe({
      organizationId: fx.orgB.organizationId,
      slug: `caps-b-${tag}-${Math.random().toString(36).slice(2, 6)}`,
      name: "Caps B",
      quotas: { aiTokensPerMonth: 0, aiRequestsPerMonth: 0 },
    });
    try {
      await call(fx.orgB.organizationId);
      await call(fx.orgB.organizationId);
      await call(orgA);
      expect(providerCalls).toBe(3);
    } finally {
      await tierB.cleanup();
    }
  });
});
