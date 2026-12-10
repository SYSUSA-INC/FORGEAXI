/**
 * BL-STAB-14b item 4 (owner, 2026-12-10) — a stage moves only by the
 * Pipeline's Move and Decide: editing an opportunity never changes its
 * stage, and a new one starts at Identify, or Evaluate for a Sources
 * Sought, whatever the caller sends.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "capture@stage-setters.test",
  name: "Capture Lead",
  image: null as null,
  isSuperadmin: false as const,
  organizationId: "PLACEHOLDER",
  role: "admin" as const,
};

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: sessionUserStub.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { createOpportunityAction, updateOpportunityAction } from "@/app/(app)/opportunities/actions";

describe("BL-STAB-14b item 4 — no stage picker on create or edit", () => {
  let fx: TwoTenantFixture;

  beforeEach(async () => {
    fx = await createTwoTenants("stagesetters");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  const stageOf = async (id: string) => (await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, id)))[0]?.stage;

  it("starts a new one at Identify or Evaluate, never later", async () => {
    const late = await createOpportunityAction({ title: "Asked for Submitted", stage: "submitted" });
    expect(late.ok).toBe(true);
    if (late.ok) expect(await stageOf(late.id)).toBe("identified");
    const ss = await createOpportunityAction({ title: "A Sources Sought", stage: "sources_sought" });
    if (ss.ok) expect(await stageOf(ss.id)).toBe("sources_sought");
  });

  it("keeps the stage when an opportunity is edited, whatever the form sends", async () => {
    const [opp] = await db
      .insert(opportunities)
      .values({ organizationId: fx.orgA.organizationId, title: "At Plan", stage: "capture" })
      .returning({ id: opportunities.id });
    const res = await updateOpportunityAction(opp!.id, { title: "At Plan, renamed", stage: "won" });
    expect(res).toEqual({ ok: true });
    expect(await stageOf(opp!.id)).toBe("capture");
    // A form that sends no stage at all used to put it back to Identified.
    await updateOpportunityAction(opp!.id, { title: "At Plan, again" });
    expect(await stageOf(opp!.id)).toBe("capture");
  });
});

describe("BL-STAB-14b item 4 — the gate only walks away", () => {
  let fx: TwoTenantFixture;
  beforeEach(async () => {
    fx = await createTwoTenants("stagegate");
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
  });
  afterEach(async () => {
    await fx.cleanup();
  });

  it("closes as No bid with a reason kept in the audit, and refuses any other stage or no reason", async () => {
    const { closeOpportunityAction } = await import("@/app/(app)/opportunities/[id]/evaluation-actions");
    const { auditLogs } = await import("@/db/schema");
    const { and, desc } = await import("drizzle-orm");
    const [opp] = await db
      .insert(opportunities)
      .values({ organizationId: fx.orgA.organizationId, title: "At Plan", stage: "capture" })
      .returning({ id: opportunities.id });
    expect(await closeOpportunityAction(opp!.id, "won" as "lost", "We won it, says the form")).toMatchObject({ ok: false });
    expect(await closeOpportunityAction(opp!.id, "no_bid", "short")).toMatchObject({ ok: false });
    expect((await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, opp!.id)))[0]?.stage).toBe("capture");

    expect(await closeOpportunityAction(opp!.id, "no_bid", "The incumbent's price is out of reach.")).toEqual({ ok: true });
    expect((await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, opp!.id)))[0]?.stage).toBe("no_bid");
    const [audit] = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.resourceId, opp!.id), eq(auditLogs.action, "opportunity.gate_decision")))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    expect(audit?.metadata).toMatchObject({ toStage: "no_bid", reason: "The incumbent's price is out of reach." });
  });

  it("cannot close another organization's opportunity", async () => {
    const { closeOpportunityAction } = await import("@/app/(app)/opportunities/[id]/evaluation-actions");
    const [other] = await db
      .insert(opportunities)
      .values({ organizationId: fx.orgB.organizationId, title: "B's", stage: "capture" })
      .returning({ id: opportunities.id });
    expect(await closeOpportunityAction(other!.id, "no_bid", "Not ours to close at all")).toEqual({ ok: false, error: "Opportunity not found." });
  });
});
