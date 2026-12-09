/**
 * BL-PIPELINE-FLOW — "Move to Evaluate" and the like on the Pipeline
 * page: one step down the funnel, audited, never twice on a double
 * click, and never on another workspace's opportunity.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, opportunities, opportunityActivities } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "capture@pipeline-move.test",
  name: "Capture Lead",
  image: null as null,
  isSuperadmin: false as const,
  organizationId: "PLACEHOLDER",
  role: "member" as const,
};

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: sessionUserStub.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => sessionUserStub,
  getSessionUser: async () => sessionUserStub,
}));

import { movePipelineStageAction } from "@/app/(app)/pipeline/actions";

describe("BL-PIPELINE-FLOW — the Pipeline page's move button", () => {
  let fx: TwoTenantFixture;
  let oppId = "";

  const actAs = (org: TwoTenantFixture["orgA"]) => {
    sessionUserStub.id = org.userId;
    sessionUserStub.organizationId = org.organizationId;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("pipemove");
    const [o] = await db
      .insert(opportunities)
      .values({ organizationId: fx.orgA.organizationId, title: "Cloud migration", stage: "identified" })
      .returning({ id: opportunities.id });
    oppId = o!.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  const stageOf = async () => (await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, oppId)))[0]!.stage;

  it("moves Identified to Evaluated, with a timeline row and an audit row", async () => {
    actAs(fx.orgA);
    expect(await movePipelineStageAction(oppId, "identified")).toEqual({ ok: true, to: "sources_sought" });
    expect(await stageOf()).toBe("sources_sought");
    const acts = await db.select().from(opportunityActivities).where(eq(opportunityActivities.opportunityId, oppId));
    expect(acts.map((a) => a.metadata)).toEqual([expect.objectContaining({ from: "identified", to: "sources_sought", source: "pipeline_move" })]);
    const audits = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.resourceId, oppId), eq(auditLogs.action, "opportunity.advance_stage")));
    expect(audits).toHaveLength(1);
  });

  it("a second click from the stage it has left changes nothing", async () => {
    actAs(fx.orgA);
    await movePipelineStageAction(oppId, "identified");
    const again = await movePipelineStageAction(oppId, "identified");
    expect(again.ok).toBe(false);
    expect(await stageOf()).toBe("sources_sought");
  });

  it("Submitted has no move here, and another workspace can't move it", async () => {
    actAs(fx.orgB);
    expect(await movePipelineStageAction(oppId, "identified")).toEqual({ ok: false, error: "Opportunity not found." });
    expect(await stageOf()).toBe("identified");

    actAs(fx.orgA);
    await db.update(opportunities).set({ stage: "submitted" }).where(eq(opportunities.id, oppId));
    expect(await movePipelineStageAction(oppId, "submitted")).toMatchObject({ ok: false });
    expect(await stageOf()).toBe("submitted");
  });

  it("BL-PIPELINE-EXPIRED: an expired opportunity is not moved on, even from a stale page", async () => {
    actAs(fx.orgA);
    await db.update(opportunities).set({ stage: "qualification", responseDueDate: new Date(Date.now() - 3 * 86_400_000) }).where(eq(opportunities.id, oppId));
    const res = await movePipelineStageAction(oppId, "qualification");
    expect(res).toMatchObject({ ok: false });
    expect(await stageOf()).toBe("qualification");
    // Corrected date: it moves on again.
    await db.update(opportunities).set({ responseDueDate: new Date(Date.now() + 10 * 86_400_000) }).where(eq(opportunities.id, oppId));
    expect(await movePipelineStageAction(oppId, "qualification")).toEqual({ ok: true, to: "capture" });
  });
});
