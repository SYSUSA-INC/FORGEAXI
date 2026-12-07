/**
 * BL-ACCESS-REQUEST phase 4 — a partner user's colleague asks to join
 * (docs/design/BL-ACCESS-REQUEST.md §7.4, tests §8), against Postgres, two
 * tenants:
 *
 * - "Invite a colleague" makes a one-use, 14-day link; only its sha-256 is
 *   stored; at most 10 open per opportunity per partner user; audited;
 * - the link's page names the customer, the opportunity, the partner
 *   company and who sent it; an unknown token learns nothing;
 * - the colleague's form uses the link once; the confirmed request goes to
 *   the customer's admins by the link (a public mailbox is fine), shown as
 *   "Partner: company, for opportunity, asked via person's link", never to
 *   another tenant;
 * - Approve gives the Partner role and the grant for that opportunity and
 *   partner company only; another tenant's admin cannot decide it;
 * - refused when the opportunity is closed, the partner removed, or the
 *   link's maker lost access; an expired link is closed by the sweep.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({
  confirm: [] as { to: string; requestId: string; token: string; organizationName?: string }[],
  rejected: [] as { to: string; reason: string; organizationName?: string }[],
  invites: [] as { to: string; role: string }[],
}));
const session = vi.hoisted(() => ({ id: "", email: "", organizationId: "" }));

vi.mock("@/lib/email", () => ({
  sendAccessRequestConfirmEmail: async (o: { to: string; requestId: string; token: string }) => void sent.confirm.push(o),
  sendAccessRequestUnroutedEmail: async () => undefined,
  sendAccessRequestAlreadyMemberEmail: async () => undefined,
  sendAccessRequestExpiredEmail: async () => undefined,
  sendAccessRequestRejectedEmail: async (o: { to: string; reason: string }) => void sent.rejected.push(o),
  sendAccessRequestApprovedEmail: async () => undefined,
  sendEmailTracked: async () => ({ stubbed: false, id: "msg" }),
  emailShell: (_t: string, body: string) => body,
}));
vi.mock("@/lib/auth-helpers", async () => {
  const { findPartnerGrant } = await import("@/lib/partner-users");
  return {
    requireAuth: async () => ({ id: session.id, email: session.email, name: "Ada Admin", isSuperadmin: false }),
    requireCurrentOrg: async () => ({ user: { id: session.id }, organizationId: session.organizationId, isImpersonating: false }),
    requireOrgAdmin: async () => ({ id: session.id }),
    requirePartnerOpportunity: async (opportunityId: string) => {
      const g = await findPartnerGrant(session.organizationId, opportunityId, { userId: session.id, email: session.email });
      if (!g) throw new Error("REDIRECT:/partner-work");
      return { user: { id: session.id, email: session.email }, email: session.email, organizationId: session.organizationId, partnerId: g.partnerId, grantId: g.id };
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/invite-send", () => ({
  deliverInvite: async (o: { to: string; role: string }) => {
    sent.invites.push({ to: o.to, role: o.role });
    return { inviteUrl: "https://example.test/invite", emailSent: true };
  },
}));
vi.mock("@/lib/notification-dispatcher", () => ({ dispatchTriggerEvent: async () => undefined }));

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, auditLogs, companies, memberships, opportunities, opportunityPartnerMembers, opportunityPartners, users } from "@/db/schema";
import { listAccessRequests, sweepAccessRequests } from "@/lib/access-request-admin";
import { PARTNER_LINK_REFUSAL_TEXT, validateAccessRequest } from "@/lib/access-request-logic";
import { confirmAccessRequest } from "@/lib/access-requests";
import { addPartnerCandidate } from "@/lib/capture-store";
import { hashLinkToken, loadPartnerLink, submitPartnerLinkRequest } from "@/lib/partner-request-links";
import { approveAccessRequestAction } from "@/app/(app)/users/access-request-actions";
import { createColleagueLinkAction } from "@/app/partner-work/[opportunityId]/actions";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const TAG = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const MAKER = `pcl-${TAG}`;
const MAKER_EMAIL = `${MAKER}@alpha-partner.test`;
const COLLEAGUE = `colleague-${TAG}@gmail.com`;

let fx: TwoTenantFixture;
let partnerId: string;
let dropPlan: () => Promise<void>;

const org = () => fx.orgA.organizationId;
const opp = () => fx.orgA.opportunityId;
const asMaker = () => Object.assign(session, { id: MAKER, email: MAKER_EMAIL, organizationId: org() });
const asAdmin = (o = fx.orgA) => Object.assign(session, { id: o.userId, email: `admin-${TAG}@a.test`, organizationId: o.organizationId });

async function makeLink(): Promise<string> {
  asMaker();
  const res = await createColleagueLinkAction({ opportunityId: opp() });
  if (!res.ok) throw new Error(res.error);
  return res.url.split("/request-access/partner/")[1]!;
}

function colleague(email = COLLEAGUE) {
  const v = validateAccessRequest({ email, name: "Casey Colleague", jobTitle: "Engineer", note: "Pat asked me to help." }, { allowPublicMailbox: true });
  if (!v.ok) throw new Error(v.error);
  return v.value;
}

async function askAndConfirm(token: string, email = COLLEAGUE): Promise<{ requestId: string; decision: unknown }> {
  expect(await submitPartnerLinkRequest({ token, value: colleague(email), sourceIp: "203.0.113.7" })).toMatchObject({ ok: true });
  const mail = sent.confirm.find((m) => m.to === email)!;
  const res = await confirmAccessRequest({ requestId: mail.requestId, token: mail.token });
  return { requestId: mail.requestId, decision: res.ok ? res.decision : null };
}

beforeEach(async () => {
  fx = await createTwoTenants("partner-colleague");
  dropPlan = (await createTierAndSubscribe({ organizationId: org(), slug: `pcl-${TAG}-${Math.random().toString(36).slice(2, 6)}`, name: "PCL", quotas: { partnerUsersIncluded: 3, seatsIncluded: 5 } })).cleanup;
  await db.insert(users).values({ id: MAKER, email: MAKER_EMAIL, name: "Pat Partner", emailVerified: new Date() });
  await db.insert(memberships).values({ userId: MAKER, organizationId: org(), role: "partner", status: "active" });
  const [co] = await db.insert(companies).values({ organizationId: org(), name: "Alpha Partner", relationship: "teaming_partner" }).returning({ id: companies.id });
  const added = await addPartnerCandidate({ organizationId: org(), opportunityId: opp(), companyId: co!.id, actor: { userId: fx.orgA.userId } });
  partnerId = added.ok ? added.id : "";
  await db.insert(opportunityPartnerMembers).values({ organizationId: org(), opportunityId: opp(), partnerId, email: MAKER_EMAIL, name: "Pat Partner", status: "active", userId: MAKER, grantedByUserId: fx.orgA.userId, grantedAt: new Date() });
  for (const k of Object.keys(sent) as (keyof typeof sent)[]) sent[k].length = 0;
});

afterEach(async () => {
  await dropPlan();
  await fx.cleanup();
  await db.delete(users).where(eq(users.id, MAKER));
});

describe("Invite a colleague", () => {
  it("makes a one-use link, stores only its fingerprint, audits it, and stops at 10 open", async () => {
    const token = await makeLink();
    const [row] = await db.select().from(accessRequests).where(eq(accessRequests.linkTokenHash, hashLinkToken(token)));
    expect(row).toMatchObject({ status: "link", via: "partner_link", organizationId: org(), opportunityId: opp(), partnerId, linkByUserId: MAKER, email: "" });
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row!.linkExpiresAt!.getTime() - Date.now()).toBeGreaterThan(13.9 * 86_400_000);
    const audits = await db.select({ org: auditLogs.organizationId }).from(auditLogs).where(and(eq(auditLogs.action, "access_request.link_created"), eq(auditLogs.resourceId, row!.id)));
    expect(audits).toEqual([{ org: org() }]);

    for (let i = 0; i < 9; i++) await makeLink();
    expect(await createColleagueLinkAction({ opportunityId: opp() })).toMatchObject({ ok: false, error: expect.stringContaining("10 unused links") });
  });

  it("is refused without a grant on the opportunity", async () => {
    Object.assign(session, { id: MAKER, email: MAKER_EMAIL, organizationId: fx.orgB.organizationId });
    await expect(createColleagueLinkAction({ opportunityId: fx.orgB.opportunityId })).rejects.toThrow("REDIRECT");
  });
});

describe("the colleague's request", () => {
  it("names the customer and the opportunity, goes to the customer's admins once, and approving grants the Partner role there only", async () => {
    const token = await makeLink();
    const [o] = await db.select({ title: opportunities.title }).from(opportunities).where(eq(opportunities.id, opp()));
    const view = await loadPartnerLink(token);
    expect(view).toMatchObject({ ok: true, opportunityTitle: o!.title, companyName: "Alpha Partner", makerName: "Pat Partner" });
    expect(await loadPartnerLink("not-a-real-token")).toEqual({ ok: false, refusal: "unknown" });

    const { requestId, decision } = await askAndConfirm(token);
    expect(decision).toBe("open");
    expect(sent.confirm[0]!.organizationName).toBe(view.ok ? view.customerName : "");
    // One use.
    expect(await submitPartnerLinkRequest({ token, value: colleague(`other-${TAG}@gmail.com`), sourceIp: "203.0.113.7" })).toEqual({ ok: false, refusal: "used" });

    const list = await listAccessRequests(org());
    expect(list.requests).toMatchObject([{ id: requestId, email: COLLEAGUE, via: "partner_link", partner: { company: "Alpha Partner", opportunity: o!.title, linkBy: "Pat Partner" } }]);
    expect((await listAccessRequests(fx.orgB.organizationId)).requests).toEqual([]);
    const routed = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.action, "access_request.routed"), eq(auditLogs.resourceId, requestId)));
    expect(routed[0]!.metadata).toMatchObject({ via: "partner_link", opportunityId: opp(), partnerId });

    // Another tenant's admin cannot decide it.
    asAdmin(fx.orgB);
    expect(await approveAccessRequestAction({ requestId, role: "admin" })).toEqual({ ok: false, error: "Request not found." });

    asAdmin();
    expect(await approveAccessRequestAction({ requestId, role: "admin" })).toMatchObject({ ok: true, outcome: "invited", emailSent: true });
    expect(sent.invites).toEqual([{ to: COLLEAGUE, role: "partner" }]);
    const grants = await db.select().from(opportunityPartnerMembers).where(and(eq(opportunityPartnerMembers.organizationId, org()), eq(opportunityPartnerMembers.email, COLLEAGUE)));
    expect(grants).toMatchObject([{ opportunityId: opp(), partnerId, status: "active", requestedByUserId: MAKER }]);
    const approved = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.action, "access_request.approved"), eq(auditLogs.resourceId, requestId)));
    expect(approved[0]!.metadata).toMatchObject({ role: "partner", via: "partner_link", opportunityId: opp() });
  });

  it("counts a colleague already on the opportunity as already there", async () => {
    const { decision } = await askAndConfirm(await makeLink(), MAKER_EMAIL);
    expect(decision).toBe("already_member");
  });

  it("is refused once the link's maker loses access, and the admin cannot approve it", async () => {
    const { requestId } = await askAndConfirm(await makeLink());
    await db.update(opportunityPartnerMembers).set({ status: "revoked", revokedAt: new Date() }).where(eq(opportunityPartnerMembers.email, MAKER_EMAIL));
    asAdmin();
    expect(await approveAccessRequestAction({ requestId, role: "viewer" })).toMatchObject({ ok: false, error: expect.stringContaining("no longer has access") });
    const [row] = await db.select({ status: accessRequests.status }).from(accessRequests).where(eq(accessRequests.id, requestId));
    expect(row!.status).toBe("open");
  });

  it("is refused when the opportunity closed or the partner was removed, and the person is told why", async () => {
    const closedToken = await makeLink();
    const removedToken = await makeLink();
    await submitPartnerLinkRequest({ token: removedToken, value: colleague(), sourceIp: "203.0.113.7" });

    await db.update(opportunities).set({ stage: "won" }).where(eq(opportunities.id, opp()));
    expect(await loadPartnerLink(closedToken)).toEqual({ ok: false, refusal: "closed" });
    await db.update(opportunities).set({ stage: "capture" }).where(eq(opportunities.id, opp()));

    await db.delete(opportunityPartners).where(eq(opportunityPartners.id, partnerId));
    expect(await loadPartnerLink(closedToken)).toEqual({ ok: false, refusal: "partner_removed" });
    const mail = sent.confirm.find((m) => m.to === COLLEAGUE)!;
    expect(await confirmAccessRequest({ requestId: mail.requestId, token: mail.token })).toEqual({ ok: true, decision: "unrouted" });
    expect(sent.rejected).toMatchObject([{ to: COLLEAGUE, reason: PARTNER_LINK_REFUSAL_TEXT.partner_removed }]);
    expect((await listAccessRequests(org())).requests).toEqual([]);
  });

  it("expires an unused link after 14 days; the sweep closes it", async () => {
    const token = await makeLink();
    await db.update(accessRequests).set({ linkExpiresAt: new Date(Date.now() - 1000) }).where(eq(accessRequests.linkTokenHash, hashLinkToken(token)));
    expect(await loadPartnerLink(token)).toEqual({ ok: false, refusal: "expired" });
    expect((await sweepAccessRequests()).linksExpired).toBeGreaterThanOrEqual(1);
    const [row] = await db.select({ status: accessRequests.status }).from(accessRequests).where(eq(accessRequests.linkTokenHash, hashLinkToken(token)));
    expect(row!.status).toBe("expired");
  });
});
