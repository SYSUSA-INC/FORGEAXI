/**
 * BL-COMPLIANCE-OPP — one Build fills both matrices, against Postgres
 * with the AI stubbed: the requests are the capability Build's (one per
 * 40 requirements, none added), every requirement lands on a capability
 * row or a compliance item, a rebuild keeps the compliance answers, the
 * one suggestions request covers both, and another tenant's opportunity
 * is never built.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, opportunities, opportunityCapabilityMatrices, opportunityComplianceMatrices, solicitations } from "@/db/schema";
import { uncoveredRequirements } from "@/lib/capability-matrix-types";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const charged: number[] = [];
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: vi.fn(async () => undefined),
  enforceQuota: vi.fn(async (_org: string, _key: string, delta = 1) => {
    charged.push(delta);
    return { used: 0, limit: 0 };
  }),
  refundQuota: vi.fn(async () => undefined),
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/past-performance", async (orig) => ({ ...(await orig<typeof import("@/lib/past-performance")>()), listPastPerformance: vi.fn(async () => []) }));
vi.mock("@/lib/matrix-knowledge", () => ({
  selectKnowledgeForMatrix: vi.fn(async () => ({ entries: [{ id: "k1", kind: "certification", title: "SAM registration", body: "Active through 2027.", tags: [] }] })),
}));

const calls: { feature: string; content: string; system: string }[] = [];
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: vi.fn(async (o: { feature: string; system: string; messages: { content: string }[] }) => {
    const content = o.messages[0]!.content;
    calls.push({ feature: o.feature, content, system: o.system });
    const done = { stubbed: false, provider: "test", model: "test", viaTool: true };
    if (o.feature === "capability_suggestions") {
      return { ...done, data: { suggestions: [], compliance: [{ itemId: "cs2", value: "can_meet", reason: "Registration is active.", sources: ["knowledge:k1"] }, { itemId: "c1", value: "can_meet", reason: "No source.", sources: [] }] } };
    }
    // A requirement line is "- [R12] (shall; L.12) text". Section L requirements are compliance items; the rest are capabilities.
    const lines = [...content.matchAll(/^- \[(R\d+)\] \(\w+; ([^)]+)\)/gm)].map((m) => ({ cite: m[1]!, ref: m[2]! }));
    return {
      ...done,
      data: {
        questions: lines.filter((l) => !l.ref.startsWith("L.")).map((l) => ({ text: `Capability for requirement ${l.ref}`, refs: [l.cite], kind: "shall" as const, area: "Technical" })),
        compliance: lines.filter((l) => l.ref.startsWith("L.")).map((l) => ({ text: `Attachment required by ${l.ref}`, refs: [l.cite], kind: "document" as const })),
      },
    };
  }),
}));

import { buildCapabilityQuestions, suggestCapabilityAnswers } from "@/lib/capability-matrix-build";

describe("BL-COMPLIANCE-OPP — the joint Build", () => {
  let fx: TwoTenantFixture;
  // 95 requirements: every fifth one is a Section L instruction.
  const reqs = Array.from({ length: 95 }, (_, i) => ({ kind: "shall" as const, ref: i % 5 === 4 ? `L.${i + 1}` : `C.${i + 1}`, text: `Requirement ${i + 1} of the solicitation.` }));
  const a = () => ({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, actor: { userId: fx.orgA.userId } });
  const where = () => and(eq(opportunityComplianceMatrices.opportunityId, fx.orgA.opportunityId), eq(opportunityComplianceMatrices.organizationId, fx.orgA.organizationId));
  const compliance = async () => (await db.select().from(opportunityComplianceMatrices).where(where()))[0];
  const capability = async () =>
    (await db.select().from(opportunityCapabilityMatrices).where(and(eq(opportunityCapabilityMatrices.opportunityId, fx.orgA.opportunityId), eq(opportunityCapabilityMatrices.organizationId, fx.orgA.organizationId))))[0];

  beforeEach(async () => {
    fx = await createTwoTenants("compliance-build");
    charged.length = 0;
    calls.length = 0;
    await db.update(opportunities).set({ setAside: "SDVOSB" }).where(and(eq(opportunities.id, fx.orgA.opportunityId), eq(opportunities.organizationId, fx.orgA.organizationId)));
    await db.insert(solicitations).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgA.opportunityId,
      title: "RFP",
      parseStatus: "parsed",
      extractedRequirements: reqs,
      lmStructure: { sectionL: { volumes: [{ name: "Volume I", pageLimit: 30, pageLimitText: "", contents: "", quote: "Volume I shall not exceed 30 pages." }], formatRules: [], submission: [{ rule: "Submit through PIEE", quote: "Submit through PIEE." }] } },
    });
  });

  it("fills both matrices with the capability Build's three requests, and every requirement lands once", async () => {
    const res = await buildCapabilityQuestions(a());
    expect(res).toMatchObject({ ok: true, requirements: 95, uncovered: 0, aiRequests: 3, failedBatches: 0, complianceItems: 3 + 2 + 19, complianceCarried: 0 });
    expect(calls).toHaveLength(3);
    expect(charged).toEqual([3]);
    // What needs no AI is shown to the model as already listed.
    expect(calls[0]!.system).toContain("- Volume I: 30 pages");
    expect(calls[0]!.system).toContain("- Eligible for the set-aside");
    const cap = await capability();
    const comp = await compliance();
    expect(comp!.items.map((i) => i.origin)).toEqual([...Array(3).fill("standing"), ...Array(2).fill("section_l"), ...Array(19).fill("ai")]);
    expect(comp!.items.find((i) => i.id === "c1")).toMatchObject({ text: "Attachment required by L.5", refs: ["L.5"], quote: "Requirement 5 of the solicitation.", kind: "document" });
    // The Section L requirements are on the compliance matrix and on no capability row.
    expect(cap!.questions.flatMap((q) => q.refs).some((r) => r.startsWith("L."))).toBe(false);
    expect(uncoveredRequirements(reqs, cap!.questions)).toHaveLength(19);
    expect(uncoveredRequirements(reqs, [...cap!.questions, ...comp!.items])).toEqual([]);
    const [audit] = await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "opportunity.capability_questions.build")));
    expect(audit!.metadata).toMatchObject({ complianceItems: 24, complianceCarried: 0, aiRequests: 3 });
  });

  it("a rebuild keeps the compliance answers, the red-review answers and the comments on rows that are still there", async () => {
    await buildCapabilityQuestions(a());
    const at = { note: "", updatedAt: "2026-12-11T00:00:00.000Z", updatedByUserId: fx.orgA.userId };
    await db
      .update(opportunityComplianceMatrices)
      .set({ answers: { cs2: { value: "can_meet", ...at }, c1: { value: "cannot_meet", ...at }, c2: { value: "na", ...at } }, finalAnswers: { c2: { value: "met", ...at } }, rowComments: { c2: "ask contracts" }, suggestions: { l1: { value: "can_meet", reason: "r", sources: [], suggestedAt: "" } } })
      .where(where());
    // Re-parsed without requirement 5 (L.5): the item for L.10 was c2 and becomes c1.
    await db.update(solicitations).set({ extractedRequirements: reqs.filter((_, i) => i !== 4) }).where(and(eq(solicitations.opportunityId, fx.orgA.opportunityId), eq(solicitations.organizationId, fx.orgA.organizationId)));
    expect(await buildCapabilityQuestions(a())).toMatchObject({ ok: true, complianceItems: 23, complianceCarried: 2 });
    const comp = await compliance();
    expect(comp!.items.find((i) => i.id === "c1")!.refs).toEqual(["L.10"]);
    expect(Object.fromEntries(Object.entries(comp!.answers).map(([k, v]) => [k, v.value]))).toEqual({ cs2: "can_meet", c1: "na" });
    expect(comp!.finalAnswers).toMatchObject({ c1: { value: "met" } });
    expect(comp!.rowComments).toEqual({ c1: "ask contracts" });
    expect(comp!.suggestions).toEqual({});
  });

  it("the one suggestions request carries the open compliance items, and only a sourced suggestion is kept", async () => {
    await buildCapabilityQuestions(a());
    calls.length = 0;
    charged.length = 0;
    const res = await suggestCapabilityAnswers(a());
    expect(res).toMatchObject({ ok: true, complianceSuggested: 1 });
    expect(calls.map((c) => c.feature)).toEqual(["capability_suggestions"]);
    expect(charged).toEqual([1]);
    expect(calls[0]!.content).toContain("- id=cs2 | Eligibility | SAM.gov registration active");
    expect((await compliance())!.suggestions).toMatchObject({ cs2: { value: "can_meet", sources: [{ kind: "knowledge", ref: "knowledge:k1", label: "SAM registration" }] } });
    expect(Object.keys((await compliance())!.suggestions)).toEqual(["cs2"]);
    // A suggestion is not an answer.
    expect((await compliance())!.answers).toEqual({});
  });

  it("never builds or writes another tenant's compliance matrix", async () => {
    const res = await buildCapabilityQuestions({ ...a(), organizationId: fx.orgB.organizationId });
    expect(res).toEqual({ ok: false, error: "Opportunity not found." });
    expect(calls).toEqual([]);
    expect(await compliance()).toBeUndefined();
  });
});
