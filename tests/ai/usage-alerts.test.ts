/**
 * BL-AI-COST part 3 — warnings at 80% and 100% of the company's monthly
 * AI limit go to every active company admin (inbox notice; email in stub
 * mode here), once a month per threshold, and never to another company.
 * Against Postgres.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiUsageAlerts, auditLogs, memberships, notifications, users } from "@/db/schema";
import { completeForTenant, __setCompleteImplForTest } from "@/lib/ai";
import { alertIfNearAiLimit } from "@/lib/ai-usage-alerts";
import { enforceQuota, getCurrentTier } from "@/lib/subscription-gates";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

describe("BL-AI-COST part 3 — usage warnings to company admins", () => {
  let fx: TwoTenantFixture;
  let tierA: { cleanup: () => Promise<void> };
  let tierB: { cleanup: () => Promise<void> };
  const tag = Date.now().toString(36);
  const extra = [`${tag}-member`, `${tag}-admin2`];

  beforeEach(async () => {
    fx = await createTwoTenants("ai-alerts");
    tierA = await createTierAndSubscribe({
      organizationId: fx.orgA.organizationId,
      slug: `alert-a-${tag}-${Math.random().toString(36).slice(2, 6)}`,
      name: "Alerts A",
      quotas: { aiTokensPerMonth: 1000, aiRequestsPerMonth: 0 },
    });
    tierB = await createTierAndSubscribe({
      organizationId: fx.orgB.organizationId,
      slug: `alert-b-${tag}-${Math.random().toString(36).slice(2, 6)}`,
      name: "Alerts B",
      quotas: { aiTokensPerMonth: 1000, aiRequestsPerMonth: 0 },
    });
    // A second admin and a plain member in company A.
    await db.insert(users).values([
      { id: extra[0]!, email: `${extra[0]}@test`, name: "Member" },
      { id: extra[1]!, email: `${extra[1]}@test`, name: "Second admin" },
    ]);
    await db.insert(memberships).values([
      { userId: extra[0]!, organizationId: fx.orgA.organizationId, role: "author", status: "active" },
      { userId: extra[1]!, organizationId: fx.orgA.organizationId, role: "admin", status: "active" },
    ]);
  });

  afterEach(async () => {
    __setCompleteImplForTest(null);
    await db.delete(users).where(eq(users.id, extra[0]!));
    await db.delete(users).where(eq(users.id, extra[1]!));
    await tierA.cleanup();
    await tierB.cleanup();
    await fx.cleanup();
  });

  const inbox = (organizationId: string) =>
    db
      .select({ to: notifications.recipientUserId, subject: notifications.subject, kind: notifications.kind, link: notifications.linkPath })
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.kind, "ai_usage_threshold")));

  it("warns every admin once at 80%, then once at 100%, and no one else", async () => {
    const org = fx.orgA.organizationId;
    const tier = await getCurrentTier(org);

    await enforceQuota(org, "aiTokensPerMonth", 700);
    expect((await alertIfNearAiLimit(org, tier)).sent).toEqual([]);

    await enforceQuota(org, "aiTokensPerMonth", 100);
    expect((await alertIfNearAiLimit(org, tier)).sent).toEqual([{ metric: "tokens", threshold: 80 }]);
    expect((await alertIfNearAiLimit(org, tier)).sent).toEqual([]);
    let rows = await inbox(org);
    expect(rows.map((r) => r.to).sort()).toEqual([fx.orgA.userId, extra[1]!].sort());
    expect(rows[0]!.subject).toContain("has used 80% of its monthly AI tokens");
    expect(rows[0]!.link).toBe("/settings/ai-engine");

    await enforceQuota(org, "aiTokensPerMonth", 300).catch(() => undefined);
    expect((await alertIfNearAiLimit(org, tier)).sent).toEqual([{ metric: "tokens", threshold: 100 }]);
    expect((await alertIfNearAiLimit(org, tier)).sent).toEqual([]);
    rows = await inbox(org);
    expect(rows).toHaveLength(4);
    expect(rows.filter((r) => r.subject.includes("has reached its monthly limit of AI tokens"))).toHaveLength(2);

    const alerts = await db.select().from(aiUsageAlerts).where(eq(aiUsageAlerts.organizationId, org));
    expect(alerts.map((a) => [a.metric, a.threshold, a.recipients]).sort()).toEqual([
      ["tokens", 100, 2],
      ["tokens", 80, 2],
    ]);
    const audits = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, org), eq(auditLogs.action, "ai_engine.usage_alert.sent")));
    expect(audits).toHaveLength(2);

    // The other company heard nothing.
    expect(await inbox(fx.orgB.organizationId)).toEqual([]);
    expect(await db.select().from(aiUsageAlerts).where(eq(aiUsageAlerts.organizationId, fx.orgB.organizationId))).toEqual([]);
  });

  it("a jump straight past the limit sends only 'reached', and an unlimited measure is never warned about", async () => {
    const org = fx.orgA.organizationId;
    await enforceQuota(org, "aiTokensPerMonth", 1500).catch(() => undefined);
    expect((await alertIfNearAiLimit(org, await getCurrentTier(org))).sent).toEqual([{ metric: "tokens", threshold: 100 }]);
    expect(await inbox(org)).toHaveLength(2);
    expect((await db.select().from(aiUsageAlerts).where(eq(aiUsageAlerts.organizationId, org))).map((a) => a.threshold).sort()).toEqual([100, 80]);
    expect(await alertIfNearAiLimit(org, null)).toEqual({ sent: [] });
  });

  it("the gateway sends the warning after the call that crosses 80%", async () => {
    const org = fx.orgA.organizationId;
    __setCompleteImplForTest(async () => ({ text: "ok", provider: "stub" as const, model: "test-mock", inputTokens: 500, outputTokens: 350, stubbed: false }));
    await completeForTenant({ organizationId: org, feature: "section_chat", system: "x", messages: [{ role: "user", content: "y" }] });
    const rows = await inbox(org);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.subject).toContain("80%");
  });
});
