/**
 * BL-STAB-13d — a partner's cell of the capability matrix filled on the
 * partner's behalf, against Postgres, two tenants: the answer is stored
 * with the partner's own and marked with who entered it; the partner's
 * status and "submitted" time do not move; the matrix lists a partner's
 * column before it has an answer; the partner's own link keeps the note
 * only on an answer it left as entered; clearing removes both; another
 * tenant can neither enter nor read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, companies, opportunityCapabilityMatrices, opportunityPartners } from "@/db/schema";
import { addPartnerCandidate, listPartnerAnswerSheets, setPartnerStatus } from "@/lib/capture-store";
import { enterPartnerAnswer, invitePartner, savePartnerAnswersByToken } from "@/lib/partner-invite-store";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

vi.mock("@/lib/email", () => ({ emailConfigured: () => false, sendPartnerInviteEmail: vi.fn() }));

describe("BL-STAB-13d — answers entered on a partner's behalf", () => {
  let fx: TwoTenantFixture;
  let partnerId: string;

  beforeEach(async () => {
    fx = await createTwoTenants("cap-one-table");
    const [co] = await db.insert(companies).values({ organizationId: fx.orgA.organizationId, name: "Alpha Partner", relationship: "teaming_partner" }).returning({ id: companies.id });
    const added = await addPartnerCandidate({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, companyId: co!.id, actor: { userId: fx.orgA.userId } });
    partnerId = added.ok ? added.id : "";
    await db.insert(opportunityCapabilityMatrices).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgA.opportunityId,
      questions: [
        { id: "q1", text: "Operate a 24x7 SOC", refs: ["L.4.2"], kind: "shall", area: "Security" },
        { id: "q2", text: "Cleared staff", refs: [], kind: "should", area: "Staffing" },
      ],
      answers: {},
      suggestions: {},
    });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  const a = () => ({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId, actor: { userId: fx.orgA.userId, email: "me@a.example" } });
  const partner = async () => (await db.select().from(opportunityPartners).where(and(eq(opportunityPartners.id, partnerId), eq(opportunityPartners.organizationId, fx.orgA.organizationId))))[0]!;

  it("stores the answer with who entered it, and leaves the partner's status and submitted time alone", async () => {
    // A column before any answer: only when the matrix asks for it.
    expect(await listPartnerAnswerSheets(fx.orgA.organizationId, fx.orgA.opportunityId)).toEqual([]);
    expect(await listPartnerAnswerSheets(fx.orgA.organizationId, fx.orgA.opportunityId, { unanswered: true })).toMatchObject([{ id: partnerId, answers: {}, enteredBy: {} }]);

    expect(await enterPartnerAnswer({ ...a(), questionId: "q1", answer: { answer: "maybe" } })).toEqual({ ok: false, error: "Pick Yes, Partial or No." });
    expect(await enterPartnerAnswer({ ...a(), questionId: "zz", answer: { answer: "yes" } })).toMatchObject({ ok: false });
    expect(await enterPartnerAnswer({ ...a(), questionId: "q1", answer: { answer: "partial", percent: 62, evidence: "  by phone, 1 Dec  " } })).toEqual({ ok: true });

    const row = await partner();
    expect(row.partnerAnswers).toMatchObject({ q1: { answer: "partial", percent: 60, evidence: "by phone, 1 Dec" } });
    expect(row.answersEnteredBy.q1).toMatchObject({ userId: fx.orgA.userId });
    expect(row.answersEnteredBy.q1!.name.length).toBeGreaterThan(0);
    expect(row.status).toBe("candidate");
    expect(row.answeredAt).toBeNull();
    const [sheet] = await listPartnerAnswerSheets(fx.orgA.organizationId, fx.orgA.opportunityId);
    expect(sheet).toMatchObject({ id: partnerId, answeredAt: null, enteredBy: { q1: { userId: fx.orgA.userId } } });
    const audits = await db.select({ action: auditLogs.action }).from(auditLogs).where(eq(auditLogs.organizationId, fx.orgA.organizationId));
    expect(audits).toEqual(expect.arrayContaining([{ action: "opportunity.partner.answers.enter_on_behalf" }]));
  });

  it("the partner's own link keeps the note only on an answer it left as entered; Clear removes the answer and the note", async () => {
    await enterPartnerAnswer({ ...a(), questionId: "q1", answer: { answer: "yes", evidence: "by phone" } });
    await enterPartnerAnswer({ ...a(), questionId: "q2", answer: { answer: "no" } });
    const invite = await invitePartner({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId, email: "pat@alpha.example", actor: { userId: fx.orgA.userId } });
    if (!invite.ok) throw new Error(invite.error);
    const token = decodeURIComponent(invite.link.split("/partner/")[1]!);
    expect(await savePartnerAnswersByToken({ token, answers: { q1: { answer: "yes", evidence: "by phone" }, q2: { answer: "yes", evidence: "12 cleared staff" } }, certifications: {}, submit: true })).toMatchObject({ ok: true });
    let row = await partner();
    expect(Object.keys(row.answersEnteredBy)).toEqual(["q1"]);
    expect(row.partnerAnswers.q2).toMatchObject({ answer: "yes", evidence: "12 cleared staff" });

    expect(await enterPartnerAnswer({ ...a(), questionId: "q1", answer: null })).toEqual({ ok: true });
    row = await partner();
    expect(Object.keys(row.partnerAnswers)).toEqual(["q2"]);
    expect(row.answersEnteredBy).toEqual({});
    expect(row.status).toBe("answered");
  });

  it("refuses a declined partner and another tenant", async () => {
    const other = { ...a(), organizationId: fx.orgB.organizationId, actor: { userId: fx.orgB.userId } };
    expect(await enterPartnerAnswer({ ...other, questionId: "q1", answer: { answer: "yes" } })).toEqual({ ok: false, error: "Partner not found on this opportunity." });
    expect(await enterPartnerAnswer({ ...a(), opportunityId: fx.orgB.opportunityId, questionId: "q1", answer: { answer: "yes" } })).toEqual({ ok: false, error: "Partner not found on this opportunity." });
    expect((await partner()).partnerAnswers).toEqual({});
    expect(await listPartnerAnswerSheets(fx.orgB.organizationId, fx.orgA.opportunityId, { unanswered: true })).toEqual([]);

    await setPartnerStatus({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId, status: "declined", actor: { userId: fx.orgA.userId } });
    expect(await enterPartnerAnswer({ ...a(), questionId: "q1", answer: { answer: "yes" } })).toMatchObject({ ok: false });
    expect((await partner()).partnerAnswers).toEqual({});
  });
});
