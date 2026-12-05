/**
 * BL-ACCESS-REQUEST phase 3b — the Partner workspace, per opportunity
 * (docs/design/BL-ACCESS-REQUEST.md §7.2, tests §8), against Postgres,
 * two tenants:
 *
 * - a partner user reads and answers only their own company's capability
 *   questions: never the customer's answers, never another partner's; the
 *   save is audited and the granting admin is told on submit;
 * - only files ticked "Shared with partners" are listed and open (a 404
 *   for anything else, of this opportunity or another tenant's); each
 *   open is audited; ticking and unticking is audited;
 * - "your people" lists the company's own active partner users only;
 * - without a grant (none, revoked, or another opportunity) every part is
 *   refused.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock(), signOut: vi.fn(), signIn: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

import { db } from "@/db";
import { auditLogs, companies, notifications, opportunityCapabilityMatrices, opportunityPartnerMembers, opportunityPartners, solicitationDocuments, solicitations, users } from "@/db/schema";
import { addPartnerCandidate } from "@/lib/capture-store";
import { getStorageProvider } from "@/lib/storage";
import { listOpportunityAttachments, setAttachmentShared } from "@/lib/opportunity-attachments";
import { loadPartnerMatrixForPartner } from "@/lib/partner-invite-store";
import { listPartnerPeople } from "@/lib/partner-workspace";
import { savePartnerWorkAnswersAction } from "@/app/partner-work/[opportunityId]/actions";
import { GET } from "@/app/api/partner-work/[opportunityId]/files/[kind]/[fileId]/route";
import { createTwoTenants, type TenantFixture, type TwoTenantFixture } from "../helpers/fixtures";

const TAG = Date.now().toString(36);
const PARTNER = `pw-${TAG}`;
const PARTNER_EMAIL = `${PARTNER}@alpha-partner.test`;
const PDF = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");

let fx: TwoTenantFixture;
let alphaId: string;
let betaId: string;

const org = () => fx.orgA.organizationId;
const opp = () => fx.orgA.opportunityId;

function signedInAsPartner(organizationId: string) {
  authMock.mockResolvedValue({ user: { id: PARTNER, email: PARTNER_EMAIL, name: "Pat Partner", isSuperadmin: false, organizationId, role: "partner", mfa: "ok", pid: null } });
}

async function partner(t: TenantFixture, name: string): Promise<string> {
  const [co] = await db.insert(companies).values({ organizationId: t.organizationId, name, relationship: "teaming_partner" }).returning({ id: companies.id });
  const added = await addPartnerCandidate({ organizationId: t.organizationId, opportunityId: t.opportunityId, companyId: co!.id, actor: { userId: t.userId } });
  if (!added.ok) throw new Error("partner not added");
  return added.id;
}

async function grant(partnerId: string, email: string, name: string, status: "active" | "requested" | "revoked" = "active", t: TenantFixture = fx.orgA) {
  await db.insert(opportunityPartnerMembers).values({ organizationId: t.organizationId, opportunityId: t.opportunityId, partnerId, email, name, status, grantedByUserId: t.userId, grantedAt: new Date() });
}

async function addFile(t: TenantFixture, name: string, over: Partial<typeof solicitations.$inferInsert> = {}): Promise<string> {
  const key = `org/${t.organizationId}/solicitation/${Math.random().toString(36).slice(2)}/${name}`;
  await getStorageProvider().put({ key, bytes: PDF, contentType: "application/pdf" });
  const [row] = await db
    .insert(solicitations)
    .values({ organizationId: t.organizationId, opportunityId: t.opportunityId, title: name, fileName: name, fileSize: PDF.byteLength, contentType: "application/pdf", storagePath: key, source: "upload", ...over })
    .returning({ id: solicitations.id });
  return row!.id;
}

const open = (opportunityId: string, kind: string, fileId: string) => GET(new Request("http://x/"), { params: { opportunityId, kind, fileId } });

beforeEach(async () => {
  fx = await createTwoTenants("partner-workspace");
  await db.insert(users).values({ id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() });
  alphaId = await partner(fx.orgA, "Alpha Partner");
  betaId = await partner(fx.orgA, "Beta Partner");
  await db.insert(opportunityCapabilityMatrices).values({
    organizationId: org(),
    opportunityId: opp(),
    questions: [
      { id: "q1", text: "Operate a 24x7 SOC", refs: ["L.4.2"], kind: "shall", area: "Security", ours: { answer: "yes", evidence: "Our own SOC" } },
      { id: "q2", text: "Cleared staff", refs: [], kind: "should", area: "Staffing" },
    ] as never,
  });
  await db
    .update(opportunityPartners)
    .set({ partnerAnswers: { q1: { answer: "no", percent: null, evidence: "Beta secret", updatedAt: "" } } })
    .where(eq(opportunityPartners.id, betaId));
  await grant(alphaId, PARTNER_EMAIL, "Pat Partner");
});

afterEach(async () => {
  await fx.cleanup();
  await db.delete(users).where(eq(users.id, PARTNER));
  authMock.mockReset();
});

describe("the capability matrix in the Partner workspace", () => {
  it("shows the partner's own questions and answers only, and saves them for the grant's company", async () => {
    const view = await loadPartnerMatrixForPartner({ organizationId: org(), opportunityId: opp(), partnerId: alphaId });
    expect(view!.companyName).toBe("Alpha Partner");
    expect(view!.questions.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(JSON.stringify(view)).not.toContain("Our own SOC");
    expect(JSON.stringify(view)).not.toContain("Beta secret");
    expect(view!.answers).toEqual({});

    signedInAsPartner(org());
    const res = await savePartnerWorkAnswersAction({ opportunityId: opp(), answers: { q1: { answer: "yes", evidence: "Alpha SOC" } }, certifications: {}, submit: true });
    expect(res).toEqual({ ok: true, submitted: true });
    const [alpha] = await db.select().from(opportunityPartners).where(eq(opportunityPartners.id, alphaId));
    const [beta] = await db.select().from(opportunityPartners).where(eq(opportunityPartners.id, betaId));
    expect(alpha!.partnerAnswers.q1!.evidence).toBe("Alpha SOC");
    expect(alpha!.status).toBe("answered");
    expect(beta!.partnerAnswers.q1!.evidence).toBe("Beta secret");
    const audit = await db.select({ action: auditLogs.action, actor: auditLogs.actorUserId }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "opportunity.partner.answers.submit")));
    expect(audit).toEqual([{ action: "opportunity.partner.answers.submit", actor: PARTNER }]);
    const told = await db.select({ to: notifications.recipientUserId }).from(notifications).where(and(eq(notifications.organizationId, org()), eq(notifications.kind, "partner_answered")));
    expect(told.map((n) => n.to)).toEqual([fx.orgA.userId]);
  });

  it("refuses a partner user without an active grant: none, revoked, or another tenant's opportunity", async () => {
    signedInAsPartner(org());
    await db.update(opportunityPartnerMembers).set({ status: "revoked" }).where(eq(opportunityPartnerMembers.organizationId, org()));
    await expect(savePartnerWorkAnswersAction({ opportunityId: opp(), answers: {}, certifications: {}, submit: false })).rejects.toThrow("REDIRECT:/partner-work");
    signedInAsPartner(org());
    await expect(savePartnerWorkAnswersAction({ opportunityId: fx.orgB.opportunityId, answers: {}, certifications: {}, submit: false })).rejects.toThrow("REDIRECT:/partner-work");
    expect((await db.select().from(opportunityPartners).where(eq(opportunityPartners.id, alphaId)))[0]!.partnerAnswers).toEqual({});
  });
});

describe("documents shared with partners", () => {
  it("lists and opens only ticked files, audits each open, and 404s the rest", async () => {
    const shared = await addFile(fx.orgA, "RFP.pdf");
    const hidden = await addFile(fx.orgA, "Pricing.pdf");
    const [doc] = await db
      .insert(solicitationDocuments)
      .values({ organizationId: org(), solicitationId: shared, fileName: "PWS.pdf", fileSize: PDF.byteLength, storagePath: (await db.select({ p: solicitations.storagePath }).from(solicitations).where(eq(solicitations.id, shared)))[0]!.p })
      .returning({ id: solicitationDocuments.id });
    const otherTenant = await addFile(fx.orgB, "B.pdf", { sharedWithPartners: true });

    expect(await setAttachmentShared({ organizationId: org(), opportunityId: opp(), kind: "solicitation", id: shared, shared: true, actor: { userId: fx.orgA.userId } })).toEqual({ ok: true });
    expect(await setAttachmentShared({ organizationId: org(), opportunityId: opp(), kind: "document", id: doc!.id, shared: true, actor: { userId: fx.orgA.userId } })).toEqual({ ok: true });
    // Another tenant cannot tick this tenant's file.
    expect(await setAttachmentShared({ organizationId: fx.orgB.organizationId, opportunityId: opp(), kind: "solicitation", id: hidden, shared: true, actor: { userId: fx.orgB.userId } })).toEqual({ ok: false, error: "File not found." });

    const list = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp(), sharedOnly: true });
    expect(list.map((f) => f.fileName).sort()).toEqual(["PWS.pdf", "RFP.pdf"]);
    const all = await listOpportunityAttachments({ organizationId: org(), opportunityId: opp() });
    expect(all.find((f) => f.id === hidden)!.shared).toBe(false);

    signedInAsPartner(org());
    const ok = await open(opp(), "solicitation", shared);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toContain("inline");
    signedInAsPartner(org());
    expect((await open(opp(), "document", doc!.id)).status).toBe(200);
    signedInAsPartner(org());
    expect((await open(opp(), "solicitation", hidden)).status).toBe(404);
    signedInAsPartner(org());
    expect((await open(opp(), "solicitation", otherTenant)).status).toBe(404);
    signedInAsPartner(org());
    expect((await open(opp(), "bogus", shared)).status).toBe(404);

    const reads = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "partner.file.read")));
    expect(reads).toHaveLength(2);
    const ticks = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, org()), eq(auditLogs.action, "opportunity.attachment.share")));
    expect(ticks).toHaveLength(2);

    // Unticking closes it at once.
    await setAttachmentShared({ organizationId: org(), opportunityId: opp(), kind: "solicitation", id: shared, shared: false, actor: { userId: fx.orgA.userId } });
    signedInAsPartner(org());
    expect((await open(opp(), "solicitation", shared)).status).toBe(404);
  });

  it("refuses the file route without a grant", async () => {
    const shared = await addFile(fx.orgA, "RFP.pdf", { sharedWithPartners: true });
    await db.update(opportunityPartnerMembers).set({ status: "revoked" }).where(eq(opportunityPartnerMembers.organizationId, org()));
    signedInAsPartner(org());
    await expect(open(opp(), "solicitation", shared)).rejects.toThrow("REDIRECT:/partner-work");
  });
});

describe("your people on this opportunity", () => {
  it("lists the company's own active partner users, not requested ones and not another partner's", async () => {
    await grant(alphaId, `colleague-${TAG}@alpha-partner.test`, "Cole League");
    await grant(alphaId, `waiting-${TAG}@alpha-partner.test`, "Wait Ing", "requested");
    await grant(betaId, `beta-${TAG}@beta.test`, "Bea Ta");
    const people = await listPartnerPeople({ organizationId: org(), opportunityId: opp(), partnerId: alphaId });
    expect(people.map((p) => p.name)).toEqual(["Cole League", "Pat Partner"]);
    expect(await listPartnerPeople({ organizationId: fx.orgB.organizationId, opportunityId: opp(), partnerId: alphaId })).toEqual([]);
  });
});
