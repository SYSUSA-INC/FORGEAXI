/**
 * BL-EVAL-AUTO (owner, 2026-12-02 and 2026-12-11) — the scorecard fills from
 * the capability matrix; a score moved off its calculated value is saved
 * only with a reason, kept with the evaluation and in the audit entry
 * (convention 16); a matrix answer moves the scores not set by hand.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, knowledgeEntries, opportunities, opportunityCapabilityMatrices, opportunityEvaluations } from "@/db/schema";
import type { CapabilityAnswerValue } from "@/lib/capability-matrix-types";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "admin@eval-auto.test",
  name: "Admin",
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

import { saveEvaluationAction } from "@/app/(app)/opportunities/[id]/evaluation-actions";
import { answerCapabilityQuestionAction } from "@/app/(app)/opportunities/[id]/capability-matrix-actions";
import { loadAutoScores } from "@/lib/evaluation-auto-store";

const MIGRATION = readFileSync(join(process.cwd(), "drizzle/0226_evaluation_manual_scores.sql"), "utf8");

const question = (id: string) => ({ id, text: `Capability ${id}`, refs: [], kind: "shall" as const, area: "" });
const answer = (value: CapabilityAnswerValue) => ({ value, evidence: "", partnerCompanyId: null, updatedAt: "", updatedByUserId: "" });

describe("BL-EVAL-AUTO — the scorecard from the capability matrix", () => {
  let fx: TwoTenantFixture;
  let org: string;
  let opp: string;

  beforeEach(async () => {
    fx = await createTwoTenants("evalauto");
    org = fx.orgA.organizationId;
    opp = fx.orgA.opportunityId;
    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = org;
    await db.update(opportunities).set({ agency: "Department of the Navy", valueHigh: "$2M" }).where(eq(opportunities.id, opp));
    await db.insert(opportunityCapabilityMatrices).values({
      organizationId: org,
      opportunityId: opp,
      questions: [question("a"), question("b"), question("c"), question("d")],
      answers: { a: answer("have_proven"), b: answer("have_unproven"), c: answer("gap_partner"), d: answer("gap_none") },
    });
    await db.insert(knowledgeEntries).values({
      organizationId: org,
      kind: "past_performance",
      title: "Navy award",
      body: "Ship maintenance.",
      metadata: { customer: "Department of the Navy", value: "$2M" },
    });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  const base = { strategicFit: 50, competitivePosture: 25, resourceAvailability: 75, customerRelationship: 50, financialAttractiveness: 100, rationale: "" };

  it("migration 0226 is idempotent", async () => {
    await db.execute(sql.raw(MIGRATION.replace(/^\s*--.*$/gm, "")));
    await db.execute(sql.raw(MIGRATION.replace(/^\s*--.*$/gm, "")));
  });

  it("calculates the five scores; another company's opportunity has none", async () => {
    const auto = await loadAutoScores(org, opp);
    expect(auto && Object.fromEntries(Object.entries(auto).map(([k, v]) => [k, v.value]))).toEqual({
      strategicFit: 50,
      competitivePosture: 25,
      resourceAvailability: 75,
      customerRelationship: 50,
      financialAttractiveness: 100,
    });
    expect(await loadAutoScores(org, fx.orgB.opportunityId)).toBeNull();
  });

  it("saves the calculated values without asking; a changed score needs a reason, kept and audited", async () => {
    expect(await saveEvaluationAction({ opportunityId: opp, ...base })).toEqual({ ok: true });

    const moved = { ...base, competitivePosture: 60 };
    const refused = await saveEvaluationAction({ opportunityId: opp, ...moved });
    expect(refused).toMatchObject({ ok: false, needReasons: ["competitivePosture"] });

    expect(await saveEvaluationAction({ opportunityId: opp, ...moved, reasons: { competitivePosture: "We know the incumbent well" } })).toEqual({ ok: true });
    const [row] = await db.select().from(opportunityEvaluations).where(and(eq(opportunityEvaluations.organizationId, org), eq(opportunityEvaluations.opportunityId, opp)));
    expect(row.competitivePosture).toBe(60);
    expect(row.manualScores.competitivePosture).toMatchObject({ value: 60, auto: 25, reason: "We know the incumbent well", byUserId: fx.orgA.userId });
    const [audit] = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, org), eq(auditLogs.action, "opportunity.evaluation.save")))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    expect(audit.metadata).toMatchObject({ manualChanges: { competitivePosture: { calculated: 25, value: 60, reason: "We know the incumbent well" } } });

    // Saving again at the same value keeps the reason and does not ask again.
    expect(await saveEvaluationAction({ opportunityId: opp, ...moved })).toEqual({ ok: true });
    // Back to the calculated value: no longer set by hand.
    expect(await saveEvaluationAction({ opportunityId: opp, ...base })).toEqual({ ok: true });
    const [after] = await db.select().from(opportunityEvaluations).where(and(eq(opportunityEvaluations.organizationId, org), eq(opportunityEvaluations.opportunityId, opp)));
    expect(after.manualScores).toEqual({});
  });

  it("a matrix answer moves the saved scores not set by hand", async () => {
    await saveEvaluationAction({ opportunityId: opp, ...base, competitivePosture: 60, reasons: { competitivePosture: "We know the incumbent well" } });
    expect(await answerCapabilityQuestionAction({ opportunityId: opp, questionId: "d", value: "have_unproven", evidence: "", partnerCompanyId: null })).toEqual({ ok: true });
    const [row] = await db.select().from(opportunityEvaluations).where(and(eq(opportunityEvaluations.organizationId, org), eq(opportunityEvaluations.opportunityId, opp)));
    expect(row.strategicFit).toBe(75);
    expect(row.competitivePosture).toBe(60);
    const audits = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, org), eq(auditLogs.action, "opportunity.evaluation.auto_update")));
    expect(audits).toHaveLength(1);
    expect(audits[0].metadata).toMatchObject({ changed: { strategicFit: { from: 50, to: 75 } } });
  });
});
