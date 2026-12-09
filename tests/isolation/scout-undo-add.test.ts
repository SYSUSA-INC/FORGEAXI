/**
 * BL-SCOUT-UNDO-ADD (owner, 2026-12-09; decided "Remove, back to Scout") —
 * taking back an accidental "Add to pipeline": the opportunity is filed
 * under Canceled pursuit as "Added by mistake", the Scout find is waiting
 * again (not reviewed, its grade withdrawn), audited; only while the
 * opportunity is still where Scout put it, never twice, never on another
 * company's opportunity.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, opportunities, opportunityActivities, scoutCandidates } from "@/db/schema";
import { decideScoutCandidate } from "@/lib/scout";
import { scoutUndoCandidate } from "@/lib/scout-undo";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "capture@scout-undo.test",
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
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

import { removeFromPipelineAction } from "@/app/(app)/pipeline/actions";

describe("BL-SCOUT-UNDO-ADD — Remove from pipeline", () => {
  let fx: TwoTenantFixture;
  let candidateId = "";
  let oppId = "";

  const actAs = (org: TwoTenantFixture["orgA"]) => {
    sessionUserStub.id = org.userId;
    sessionUserStub.organizationId = org.organizationId;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("scoutundo");
    const [c] = await db
      .insert(scoutCandidates)
      .values({ organizationId: fx.orgA.organizationId, source: "watchlist_award", noticeId: "award-undo-1", title: "Help desk recompete", noticeType: "Solicitation", fitScore: 70, recommendation: "pursue", confidence: 0.7 })
      .returning({ id: scoutCandidates.id });
    candidateId = c!.id;
    const added = await decideScoutCandidate({ organizationId: fx.orgA.organizationId, candidateId, decision: "imported", actor: { userId: fx.orgA.userId } });
    if (!added.ok || !added.opportunityId) throw new Error("setup: import failed");
    oppId = added.opportunityId;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("files it under Canceled pursuit as Added by mistake and puts the find back in Scout, audited", async () => {
    expect(await scoutUndoCandidate(fx.orgA.organizationId, oppId)).toEqual({ candidateId });
    actAs(fx.orgA);
    expect(await removeFromPipelineAction(oppId)).toEqual({ ok: true });

    const [opp] = await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, oppId));
    expect(opp!.stage).toBe("no_bid");
    const acts = await db.select().from(opportunityActivities).where(eq(opportunityActivities.opportunityId, oppId));
    expect(acts.map((a) => [a.body, a.metadata])).toEqual([["Added by mistake", expect.objectContaining({ from: "identified", to: "no_bid", source: "added_by_mistake" })]]);

    const [c] = await db.select().from(scoutCandidates).where(eq(scoutCandidates.id, candidateId));
    expect(c).toMatchObject({ status: "new", grade: null, decidedByUserId: null, decidedAt: null, opportunityId: null });

    const [audit] = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "scout.candidate.unimport"), eq(auditLogs.resourceId, candidateId)));
    expect(audit!.metadata).toMatchObject({ opportunityId: oppId, fromStage: "identified", step: "scout.remove_from_pipeline", reason: "Added by mistake" });

    // Not twice: the find is no longer marked added.
    expect(await removeFromPipelineAction(oppId)).toMatchObject({ ok: false });
    expect(await scoutUndoCandidate(fx.orgA.organizationId, oppId)).toBeNull();
  });

  it("is not offered once the opportunity has moved on, nor to another company", async () => {
    actAs(fx.orgB);
    expect(await removeFromPipelineAction(oppId)).toMatchObject({ ok: false });
    expect(await scoutUndoCandidate(fx.orgB.organizationId, oppId)).toBeNull();
    const [still] = await db.select({ status: scoutCandidates.status }).from(scoutCandidates).where(eq(scoutCandidates.id, candidateId));
    expect(still!.status).toBe("imported");

    await db.update(opportunities).set({ stage: "sources_sought" }).where(eq(opportunities.id, oppId));
    expect(await scoutUndoCandidate(fx.orgA.organizationId, oppId)).toBeNull();
    actAs(fx.orgA);
    expect(await removeFromPipelineAction(oppId)).toMatchObject({ ok: false });
    const [opp] = await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, oppId));
    expect(opp!.stage).toBe("sources_sought");
  });
});
