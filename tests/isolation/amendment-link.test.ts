/**
 * BL-AIX Phase 0d — an amendment belongs to its parent's opportunity, so
 * its requirements reach the shared loader, the matrix seed, the drafter
 * and Q&A flagging. Moving a parent to the pipeline (the Review page,
 * which "Convert to opportunity" opens since BL-STAB-14b item 7) carries
 * amendments uploaded before it; another workspace can't link it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { solicitations } from "@/db/schema";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "capture@amend.test",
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

import { createOpportunityAction } from "@/app/(app)/opportunities/actions";

describe("BL-AIX Phase 0d — amendments follow their parent's opportunity", () => {
  let fx: TwoTenantFixture;
  let parentId = "";
  let amendmentId = "";

  const actAs = (org: TwoTenantFixture["orgA"]) => {
    sessionUserStub.id = org.userId;
    sessionUserStub.organizationId = org.organizationId;
  };

  beforeEach(async () => {
    fx = await createTwoTenants("amendlink");
    const [parent] = await db
      .insert(solicitations)
      .values({
        organizationId: fx.orgA.organizationId,
        title: "Base RFP",
        parseStatus: "parsed",
        extractedRequirements: [{ kind: "shall", ref: "L.1", text: "Submit three volumes." }],
      })
      .returning({ id: solicitations.id });
    parentId = parent!.id;
    const [amendment] = await db
      .insert(solicitations)
      .values({
        organizationId: fx.orgA.organizationId,
        title: "Amendment 0001",
        parseStatus: "parsed",
        parentSolicitationId: parentId,
        amendmentNumber: "0001",
        extractedRequirements: [{ kind: "shall", ref: "L.2", text: "The Technical Volume shall not exceed 25 pages." }],
      })
      .returning({ id: solicitations.id });
    amendmentId = amendment!.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("moving the parent to the pipeline links its amendments, and their requirements load with the opportunity", async () => {
    actAs(fx.orgB);
    expect(await createOpportunityAction({ title: "Base RFP" }, { solicitationId: parentId })).toEqual({ ok: false, error: "That document is not in this workspace." });

    actAs(fx.orgA);
    const created = await createOpportunityAction({ title: "Base RFP" }, { solicitationId: parentId });
    if (!created.ok) throw new Error(created.error);
    const res = { opportunityId: created.id };
    const [row] = await db
      .select({ opportunityId: solicitations.opportunityId })
      .from(solicitations)
      .where(and(eq(solicitations.id, amendmentId), eq(solicitations.organizationId, fx.orgA.organizationId)));
    expect(row!.opportunityId).toBe(res.opportunityId);

    const loaded = await loadOpportunityRequirements({ organizationId: fx.orgA.organizationId, opportunityId: res.opportunityId });
    expect(loaded.requirements.map((r) => r.text)).toEqual(
      expect.arrayContaining(["Submit three volumes.", "The Technical Volume shall not exceed 25 pages."]),
    );
  });
});
