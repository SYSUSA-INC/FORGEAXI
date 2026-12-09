/**
 * BL-STAB-15 part 3d — the compliance matrix's "Run pre-flight" runs as
 * a background job.
 *
 * Two tenants. Asserts: the click queues the job and returns before the
 * pre-flight runs; the job runs the moved pre-flight for the person who
 * started it (gated on the plan's compliance matrix and metered, the
 * request refunded when nothing was assessed, audited) and links to the
 * Compliance tab; a plan refusal fails the job once; another tenant
 * cannot start it on A's proposal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, complianceItems, proposalSections } from "@/db/schema";
import { FeatureGateError } from "@/lib/subscription-gates";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false, organizationId: "", role: "admin" } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  getSessionUser: async () => session.user,
}));

const gates = { ensureFeature: vi.fn(), enforceQuota: vi.fn(), refundQuota: vi.fn() };
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: (...a: unknown[]) => gates.ensureFeature(...a),
  enforceQuota: (...a: unknown[]) => gates.enforceQuota(...a),
  refundQuota: (...a: unknown[]) => gates.refundQuota(...a),
}));
const ai = vi.hoisted(() => ({ complete: vi.fn() }));
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: (...a: unknown[]) => ai.complete(...a),
}));

import { startCompliancePreflightAction } from "@/app/(app)/proposals/[id]/compliance/actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 part 3d — Run pre-flight in the background", () => {
  let fx: TwoTenantFixture;
  let itemId: string;
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-preflight");
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    for (const g of Object.values(gates)) g.mockReset().mockResolvedValue(undefined);
    const [s] = await db
      .insert(proposalSections)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, kind: "technical", title: "Technical approach" })
      .returning({ id: proposalSections.id });
    const [i] = await db
      .insert(complianceItems)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, requirementText: "Describe the transition plan.", proposalSectionId: s!.id })
      .returning({ id: complianceItems.id });
    itemId = i!.id;
    ai.complete.mockReset().mockImplementation(async () => ({
      stubbed: false,
      provider: "test-model",
      text: "",
      data: { verdicts: [{ itemId, suggestedStatus: "partial", confidence: "high", gap: "No dates.", suggestion: "Add the dates." }] },
    }));
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("queues the pre-flight and runs it as a job that writes the verdicts", async () => {
    const started = await startCompliancePreflightAction(fx.orgA.proposalId);
    if (!started.ok) throw new Error(started.error);
    expect(ai.complete).not.toHaveBeenCalled();
    await drain();
    expect(gates.ensureFeature).toHaveBeenCalledWith(fx.orgA.organizationId, "complianceMatrix");
    expect(gates.enforceQuota).toHaveBeenCalledWith(fx.orgA.organizationId, "aiRequestsPerMonth");
    expect(ai.complete).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, feature: "compliance_preflight" }));
    const [item] = await db.select().from(complianceItems).where(eq(complianceItems.id, itemId));
    expect(item!.aiAssessment).toMatchObject({ suggestedStatus: "partial", gap: "No dates.", model: "test-model" });
    expect(await jobRow(started.job.id)).toMatchObject({
      status: "done",
      result: { message: "1 item assessed.", href: `/proposals/${fx.orgA.proposalId}/compliance` },
    });
    const audits = await db
      .select({ actorUserId: auditLogs.actorUserId })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "proposal.compliance.preflight.run")));
    expect(audits).toEqual([{ actorUserId: fx.orgA.userId }]);
    expect(gates.refundQuota).not.toHaveBeenCalled();
  });

  it("refunds when nothing was assessed, and fails once on a plan refusal", async () => {
    ai.complete.mockImplementation(async () => ({ stubbed: true, provider: "stub", text: "", data: { verdicts: [] } }));
    const started = await startCompliancePreflightAction(fx.orgA.proposalId);
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(gates.refundQuota).toHaveBeenCalledWith(fx.orgA.organizationId, "aiRequestsPerMonth");
    expect((await jobRow(started.job.id)).result.message).toBe("0 items assessed. (stub mode)");

    gates.ensureFeature.mockRejectedValue(new FeatureGateError("complianceMatrix", "Bronze"));
    const again = await startCompliancePreflightAction(fx.orgA.proposalId);
    if (!again.ok) throw new Error(again.error);
    await drain();
    expect(await jobRow(again.job.id)).toMatchObject({ status: "failed", attempts: 1 });
  });

  it("refuses another tenant's proposal", async () => {
    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await startCompliancePreflightAction(fx.orgA.proposalId)).toEqual({ ok: false, error: "Proposal not found." });
    expect(background).toHaveLength(0);
  });
});
