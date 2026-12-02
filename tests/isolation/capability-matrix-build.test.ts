/**
 * BL-STAB-13c — a capability matrix Build against Postgres, the AI
 * stubbed: every requirement is read (one call per 40), the monthly AI
 * requests are charged per call and a part that fails twice is refunded
 * and reported, the rows that came back are kept, the notice text is
 * read when nothing is parsed, and another tenant's opportunity is never
 * built.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, opportunities, opportunityCapabilityMatrices, opportunityPartners, solicitations } from "@/db/schema";
import { STANDING_QUESTIONS, uncoveredRequirements } from "@/lib/capability-matrix-types";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const charged: number[] = [];
const refunded: number[] = [];
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: vi.fn(async () => undefined),
  enforceQuota: vi.fn(async (_org: string, _key: string, delta = 1) => {
    charged.push(delta);
    return { used: 0, limit: 0 };
  }),
  refundQuota: vi.fn(async (_org: string, _key: string, count = 1) => {
    refunded.push(count);
  }),
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => ({ ok: true })) }));

/** Refs the stub refuses to answer for, however often it is asked. */
let failOn: string | null = null;
const prompts: string[] = [];
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: vi.fn(async (o: { messages: { content: string }[] }) => {
    const content = o.messages[0]!.content;
    prompts.push(content);
    // BL-STAB-13i — a requirement line is "- [R12] (shall; C.12) text": cited by its number, named here by its section.
    const lines = [...content.matchAll(/^- \[(R\d+)\] \(\w+; ([^)]+)\)/gm)].map((m) => ({ cite: m[1]!, ref: m[2]! }));
    const refs = lines.map((l) => l.ref);
    if (failOn && refs.includes(failOn)) return { stubbed: false, data: null, parseError: "bad", truncated: false, provider: "test", model: "test", viaTool: true };
    const questions = refs.length > 0 ? lines.map((l) => ({ text: `Capability for requirement ${l.ref}`, refs: [l.cite], kind: "shall" as const, area: "Technical" })) : [{ text: "Capability stated by the notice", refs: [], kind: "shall" as const, area: "Technical" }];
    return { stubbed: false, data: { questions }, provider: "test", model: "test", viaTool: true };
  }),
}));

import { buildCapabilityQuestions } from "@/lib/capability-matrix-build";

describe("BL-STAB-13c — capability matrix build in passes", () => {
  let fx: TwoTenantFixture;
  const reqs = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: "shall" as const, ref: `C.${i + 1}`, text: `The contractor shall deliver item ${i + 1}.` }));
  const a = () => ({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, actor: { userId: fx.orgA.userId } });
  const matrix = async () =>
    (await db.select().from(opportunityCapabilityMatrices).where(and(eq(opportunityCapabilityMatrices.opportunityId, fx.orgA.opportunityId), eq(opportunityCapabilityMatrices.organizationId, fx.orgA.organizationId))))[0];
  async function parsed(n: number) {
    await db.insert(solicitations).values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, title: "RFP", parseStatus: "parsed", extractedRequirements: reqs(n) });
  }

  beforeEach(async () => {
    fx = await createTwoTenants("cap-build");
    charged.length = 0;
    refunded.length = 0;
    prompts.length = 0;
    failOn = null;
  });

  it("reads all 95 requirements in three calls, charges three requests and covers every one", async () => {
    await parsed(95);
    const res = await buildCapabilityQuestions(a());
    expect(res).toMatchObject({ ok: true, requirements: 95, uncovered: 0, aiRequests: 3, failedBatches: 0, questions: STANDING_QUESTIONS.length + 95 });
    expect(prompts).toHaveLength(3);
    expect(charged).toEqual([3]);
    expect(refunded).toEqual([]);
    const row = await matrix();
    expect(uncoveredRequirements(reqs(95), row!.questions)).toEqual([]);
  });

  it("a part that fails twice is refunded and reported, and the other parts' rows are kept", async () => {
    await parsed(95);
    failOn = "C.50";
    const res = await buildCapabilityQuestions(a());
    expect(res).toMatchObject({ ok: true, requirements: 95, uncovered: 40, aiRequests: 2, failedBatches: 1 });
    // Three parts, the failing one asked twice.
    expect(prompts).toHaveLength(4);
    expect(charged).toEqual([3]);
    expect(refunded).toEqual([1]);
    expect((await matrix())!.questions.filter((q) => q.kind !== "standing")).toHaveLength(55);
  });

  it("when every part fails nothing is saved and everything is refunded", async () => {
    await parsed(10);
    failOn = "C.1";
    const res = await buildCapabilityQuestions(a());
    expect(res.ok).toBe(false);
    expect(charged).toEqual([1]);
    expect(refunded).toEqual([1]);
    expect(await matrix()).toBeUndefined();
  });

  it("with nothing parsed it reads the notice text for one request, or says there is nothing to read and charges nothing", async () => {
    const nothing = await buildCapabilityQuestions(a());
    expect(nothing).toMatchObject({ ok: false, error: expect.stringContaining("nothing to read") });
    expect(charged).toEqual([]);
    expect(prompts).toEqual([]);

    await db.update(opportunities).set({ description: "The Navy requires ServiceNow staff augmentation. ".repeat(8) }).where(and(eq(opportunities.id, fx.orgA.opportunityId), eq(opportunities.organizationId, fx.orgA.organizationId)));
    const res = await buildCapabilityQuestions(a());
    expect(res).toMatchObject({ ok: true, requirements: 0, aiRequests: 1, questions: STANDING_QUESTIONS.length + 1 });
    expect(charged).toEqual([1]);
    expect(prompts[0]).toContain("none parsed");
  });

  it("never builds another tenant's opportunity", async () => {
    await parsed(5);
    const res = await buildCapabilityQuestions({ ...a(), organizationId: fx.orgB.organizationId });
    expect(res).toEqual({ ok: false, error: "Opportunity not found." });
    expect(charged).toEqual([]);
    expect(prompts).toEqual([]);
  });
  it("BL-STAB-13d — a rebuild moves each partner's answers, the entered-by notes and the row comments with their rows", async () => {
    await parsed(3);
    expect(await buildCapabilityQuestions(a())).toMatchObject({ ok: true, partnerCarried: 0, partnerDropped: 0 });
    const [co] = await db.insert(companies).values({ organizationId: fx.orgA.organizationId, name: "Alpha Partner", relationship: "teaming_partner" }).returning({ id: companies.id });
    const ans = (evidence: string) => ({ answer: "yes" as const, percent: null, evidence, updatedAt: "" });
    const by = { userId: fx.orgA.userId, name: "Lee", at: "2026-12-01T00:00:00.000Z" };
    const [partner] = await db
      .insert(opportunityPartners)
      .values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, companyId: co!.id, partnerAnswers: { s2: ans("cleared"), q1: ans("item 1"), q2: ans("item 2") }, answersEnteredBy: { q1: by, q2: by } })
      .returning({ id: opportunityPartners.id });
    await db.update(opportunityCapabilityMatrices).set({ rowComments: { q2: "ask for the CPARS", q3: "third" } }).where(and(eq(opportunityCapabilityMatrices.opportunityId, fx.orgA.opportunityId), eq(opportunityCapabilityMatrices.organizationId, fx.orgA.organizationId)));
    // The solicitation is re-parsed without C.1: the row for C.2 becomes q1 and the one for C.3 becomes q2.
    await db.update(solicitations).set({ extractedRequirements: reqs(3).slice(1) }).where(and(eq(solicitations.opportunityId, fx.orgA.opportunityId), eq(solicitations.organizationId, fx.orgA.organizationId)));
    expect(await buildCapabilityQuestions(a())).toMatchObject({ ok: true, partnerCarried: 2, partnerDropped: 1 });
    const row = await matrix();
    expect(row!.questions.find((q) => q.id === "q1")!.refs).toEqual(["C.2"]);
    expect(row!.rowComments).toEqual({ q1: "ask for the CPARS", q2: "third" });
    const [after] = await db.select().from(opportunityPartners).where(and(eq(opportunityPartners.id, partner!.id), eq(opportunityPartners.organizationId, fx.orgA.organizationId)));
    expect(after!.partnerAnswers).toMatchObject({ s2: { evidence: "cleared" }, q1: { evidence: "item 2" } });
    expect(Object.keys(after!.partnerAnswers).sort()).toEqual(["q1", "s2"]);
    expect(after!.answersEnteredBy).toEqual({ q1: by });
  });
});
