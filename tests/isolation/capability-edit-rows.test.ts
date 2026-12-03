/**
 * BL-STAB-13h — rows added by hand and answers taken off, against
 * Postgres, two tenants: a row is added with its area and weight, an
 * answer is cleared (the row is unanswered again), a rebuild keeps the
 * added row with its answer, and another tenant changes nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunityCapabilityMatrices, solicitations } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let session = { id: "", email: "me@a.example", organizationId: "" };
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session,
  requireCurrentOrg: async () => ({ user: session, organizationId: session.organizationId, isImpersonating: false }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: vi.fn(async () => undefined),
  enforceQuota: vi.fn(async () => ({ used: 0, limit: 0 })),
  refundQuota: vi.fn(async () => undefined),
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: vi.fn(async (o: { messages: { content: string }[] }) => {
    const refs = [...o.messages[0]!.content.matchAll(/^- \[([^\]]+)\]/gm)].map((m) => m[1]!);
    return { stubbed: false, data: { questions: refs.map((ref) => ({ text: `Capability for requirement ${ref}`, refs: [ref], kind: "shall" as const, area: "Technical" })) }, provider: "test", model: "test", viaTool: true };
  }),
}));

import { addCapabilityQuestionAction, answerCapabilityQuestionAction, clearCapabilityAnswerAction } from "@/app/(app)/opportunities/[id]/capability-matrix-actions";
import { buildCapabilityQuestions } from "@/lib/capability-matrix-build";

// BL-STAB-15 — Build runs as a background job now; this file tests what it builds.
const buildCapabilityQuestionsAction = (input: { opportunityId: string }) =>
  buildCapabilityQuestions({ organizationId: session.organizationId, opportunityId: input.opportunityId, actor: { userId: session.id, email: session.email } });

describe("BL-STAB-13h — add a row, take an answer off", () => {
  let fx: TwoTenantFixture;
  const asA = () => (session = { id: fx.orgA.userId, email: "me@a.example", organizationId: fx.orgA.organizationId });
  const asB = () => (session = { id: fx.orgB.userId, email: "me@b.example", organizationId: fx.orgB.organizationId });
  const matrix = async () =>
    (await db.select().from(opportunityCapabilityMatrices).where(and(eq(opportunityCapabilityMatrices.opportunityId, fx.orgA.opportunityId), eq(opportunityCapabilityMatrices.organizationId, fx.orgA.organizationId))))[0]!;

  beforeEach(async () => {
    fx = await createTwoTenants("cap-edit-rows");
    asA();
    await db.insert(solicitations).values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, title: "RFP", parseStatus: "parsed", extractedRequirements: [1, 2].map((i) => ({ kind: "shall" as const, ref: `C.${i}`, text: `The contractor shall deliver item ${i}.` })) });
    expect(await buildCapabilityQuestionsAction({ opportunityId: fx.orgA.opportunityId })).toMatchObject({ ok: true });
  });
  afterEach(async () => {
    await fx.cleanup();
  });

  it("adds a row with its area and weight, refuses a short or repeated one, and another tenant adds nothing", async () => {
    const o = fx.orgA.opportunityId;
    expect(await addCapabilityQuestionAction({ opportunityId: o, text: "short", area: "", kind: "shall" })).toMatchObject({ ok: false });
    expect(await addCapabilityQuestionAction({ opportunityId: o, text: "  A cleared help desk in   Norfolk ", area: "technical", kind: "should" })).toEqual({ ok: true });
    expect(await addCapabilityQuestionAction({ opportunityId: o, text: "a cleared help desk in norfolk", area: "", kind: "shall" })).toMatchObject({ ok: false });
    asB();
    expect(await addCapabilityQuestionAction({ opportunityId: o, text: "Another tenant's row here", area: "", kind: "shall" })).toMatchObject({ ok: false });
    const added = (await matrix()).questions.filter((q) => q.added);
    expect(added).toMatchObject([{ text: "A cleared help desk in Norfolk", area: "Technical", kind: "should", refs: [], added: true }]);
    expect(added[0]!.id).toMatch(/^u/);
  });

  it("takes an answer off, and a rebuild keeps the added row with its answer", async () => {
    const o = fx.orgA.opportunityId;
    await addCapabilityQuestionAction({ opportunityId: o, text: "A cleared help desk in Norfolk", area: "Staffing", kind: "shall" });
    const id = (await matrix()).questions.find((q) => q.added)!.id;
    const yes = { value: "have_unproven" as const, evidence: "", partnerCompanyId: null };
    expect(await answerCapabilityQuestionAction({ opportunityId: o, questionId: id, ...yes })).toEqual({ ok: true });
    expect(await answerCapabilityQuestionAction({ opportunityId: o, questionId: "q1", ...yes })).toEqual({ ok: true });
    asB();
    expect(await clearCapabilityAnswerAction({ opportunityId: o, questionId: "q1" })).toMatchObject({ ok: false });
    asA();
    expect(Object.keys((await matrix()).answers).sort()).toEqual([id, "q1"].sort());
    expect(await clearCapabilityAnswerAction({ opportunityId: o, questionId: "q1" })).toEqual({ ok: true });
    expect(Object.keys((await matrix()).answers)).toEqual([id]);

    expect(await buildCapabilityQuestionsAction({ opportunityId: o })).toMatchObject({ ok: true, carried: 1 });
    const after = await matrix();
    expect(after.questions.filter((q) => q.added)).toMatchObject([{ id, text: "A cleared help desk in Norfolk", area: "Staffing" }]);
    expect(after.answers[id]).toMatchObject({ value: "have_unproven" });
    expect(after.questions.filter((q) => q.id.startsWith("q"))).toHaveLength(2);
  });
});
