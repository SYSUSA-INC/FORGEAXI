/**
 * BL-ACCESS-REQUEST phase 2b — the admins' side of a request against
 * Postgres (docs/design/BL-ACCESS-REQUEST.md §4.4, §5): a confirmed
 * request reaches the environment's admins with an inbox item and an
 * email; at most 30 a day, the rest wait; Approve gives someone with a
 * sign-in a membership at once and anyone else an invitation; Reject
 * needs a reason and emails it; the first decision wins and the second
 * admin learns who decided; another environment cannot decide it; each
 * decision is audited with the role or the reason.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({
  confirm: [] as { to: string; requestId: string; token: string }[],
  tracked: [] as { to: string; subject: string; text: string }[],
  approved: [] as { to: string; organizationName: string }[],
  rejected: [] as { to: string; reason: string }[],
  invites: [] as { to: string; role: string }[],
}));
const session = vi.hoisted(() => ({ id: "", email: "", organizationId: "" }));

vi.mock("@/lib/email", () => ({
  sendAccessRequestConfirmEmail: async (o: { to: string; requestId: string; token: string }) => void sent.confirm.push(o),
  sendAccessRequestUnroutedEmail: async () => undefined,
  sendAccessRequestAlreadyMemberEmail: async () => undefined,
  sendAccessRequestRejectedEmail: async (o: { to: string; reason: string }) => void sent.rejected.push(o),
  sendAccessRequestApprovedEmail: async (o: { to: string; organizationName: string }) => void sent.approved.push(o),
  sendEmailTracked: async (o: { to: string; subject: string; text: string }) => {
    sent.tracked.push(o);
    return { stubbed: false, id: "msg" };
  },
  emailShell: (_t: string, body: string) => body,
}));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => ({ id: session.id, email: session.email, name: "Admin", isSuperadmin: false }),
  requireCurrentOrg: async () => ({ user: { id: session.id }, organizationId: session.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => ({ id: session.id }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/email-deliverability", () => ({
  checkDomainDeliverability: async () => ({ verdict: "deliverable" }),
  INVITE_DOMAIN_WARNING: "",
}));
vi.mock("@/lib/invite-send", () => ({
  deliverInvite: async (o: { to: string; role: string }) => {
    sent.invites.push({ to: o.to, role: o.role });
    return { inviteUrl: "https://example.test/invite", emailSent: true };
  },
}));
vi.mock("@/lib/notification-dispatcher", () => ({ dispatchTriggerEvent: async () => undefined }));

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, allowlist, auditLogs, memberships, notifications, organizations, users } from "@/db/schema";
import { listAccessRequests } from "@/lib/access-request-admin";
import { validateAccessRequest } from "@/lib/access-request-logic";
import { confirmAccessRequest, submitAccessRequest } from "@/lib/access-requests";
import { approveAccessRequestAction, rejectAccessRequestAction } from "@/app/(app)/users/access-request-actions";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

describe("BL-ACCESS-REQUEST phase 2b — admins approve and reject", () => {
  let fx: TwoTenantFixture;
  let dropPlan: () => Promise<void>;
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const domain = `acme2b-${tag}.example`;
  const secondAdmin = `ar2b-admin-${tag}`;
  const existing = `ar2b-existing-${tag}`;

  async function openRequest(local: string): Promise<string> {
    const v = validateAccessRequest({ email: `${local}@${domain}`, name: "Ana Rivera", jobTitle: "Capture lead", note: "Please add me." });
    if (!v.ok) throw new Error(v.error);
    const { requestId } = await submitAccessRequest({ value: v.value, sourceIp: "203.0.113.9" });
    const token = sent.confirm.find((m) => m.requestId === requestId)!.token;
    expect(await confirmAccessRequest({ requestId, token })).toEqual({ ok: true, decision: "open" });
    return requestId;
  }
  function actAs(userId: string, email: string, organizationId: string) {
    session.id = userId;
    session.email = email;
    session.organizationId = organizationId;
  }
  async function audit(action: string, requestId: string) {
    return db
      .select({ org: auditLogs.organizationId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, action), eq(auditLogs.resourceId, requestId)));
  }

  beforeEach(async () => {
    fx = await createTwoTenants("access-2b");
    dropPlan = (await createTierAndSubscribe({ organizationId: fx.orgA.organizationId, slug: `ar2b-${tag}`, name: "Seats", quotas: { seatsIncluded: 50 } })).cleanup;
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    await db.insert(users).values({ id: secondAdmin, name: "Second Admin", email: `second-${tag}@${domain}`, emailVerified: new Date() });
    await db.insert(memberships).values({ userId: secondAdmin, organizationId: fx.orgA.organizationId, role: "admin", status: "active" });
    actAs(fx.orgA.userId, `admin-${tag}@${domain}`, fx.orgA.organizationId);
    for (const k of Object.keys(sent) as (keyof typeof sent)[]) sent[k].length = 0;
  });

  afterEach(async () => {
    await db.delete(accessRequests).where(eq(accessRequests.emailDomain, domain));
    await db.delete(allowlist).where(eq(allowlist.organizationId, fx.orgA.organizationId));
    await db.delete(users).where(inArray(users.id, [secondAdmin, existing]));
    await dropPlan();
    await fx.cleanup();
  });

  it("reaches every active admin with an inbox item and an email that decides nothing", async () => {
    const requestId = await openRequest("ana");
    const notes = await db
      .select({ to: notifications.recipientUserId, link: notifications.linkPath, sentAt: notifications.emailSentAt })
      .from(notifications)
      .where(and(eq(notifications.organizationId, fx.orgA.organizationId), eq(notifications.kind, "access_request")));
    expect(notes.map((n) => n.to).sort()).toEqual([fx.orgA.userId, secondAdmin].sort());
    expect(notes.every((n) => n.link === "/users?tab=requests" && n.sentAt !== null)).toBe(true);
    expect(sent.tracked).toHaveLength(2);
    expect(sent.tracked[0]!.text).toContain("Review in ForgeAXI");
    expect(sent.tracked[0]!.text).not.toMatch(/approve\?|reject\?/i);

    const list = await listAccessRequests(fx.orgA.organizationId);
    expect(list).toMatchObject({ waiting: 0, requests: [{ id: requestId, email: `ana@${domain}`, jobTitle: "Capture lead", note: "Please add me." }] });
    expect((await listAccessRequests(fx.orgB.organizationId)).requests).toEqual([]);
  });

  it("lets 30 a day reach the admins; the rest wait", async () => {
    const now = new Date();
    await db.insert(accessRequests).values(
      Array.from({ length: 30 }, (_, i) => ({
        email: `bulk${i}@${domain}`,
        emailDomain: domain,
        name: "Bulk",
        status: "open" as const,
        organizationId: fx.orgA.organizationId,
        confirmedAt: now,
        routedAt: now,
      })),
    );
    const requestId = await openRequest("late");
    const [r] = await db.select({ routedAt: accessRequests.routedAt }).from(accessRequests).where(eq(accessRequests.id, requestId));
    expect(r!.routedAt).toBeNull();
    const list = await listAccessRequests(fx.orgA.organizationId);
    expect(list.waiting).toBe(1);
    expect(list.requests.find((x) => x.id === requestId)).toBeUndefined();
    // A request that has not reached the admins cannot be decided.
    expect(await rejectAccessRequestAction({ requestId, reason: "No" })).toEqual({ ok: false, error: "This request is no longer open." });
  });

  it("approves someone with no sign-in by sending the normal invitation, and audits the role", async () => {
    const requestId = await openRequest("ana");
    expect(await approveAccessRequestAction({ requestId, role: "nope" })).toEqual({ ok: false, error: "Pick a valid role." });
    const res = await approveAccessRequestAction({ requestId, role: "author" });
    expect(res).toEqual({ ok: true, outcome: "invited", emailSent: true });
    expect(sent.invites).toEqual([{ to: `ana@${domain}`, role: "author" }]);
    const [inv] = await db.select({ role: allowlist.role, title: allowlist.title }).from(allowlist).where(and(eq(allowlist.organizationId, fx.orgA.organizationId), eq(allowlist.email, `ana@${domain}`)));
    expect(inv).toEqual({ role: "author", title: "Capture lead" });
    const [r] = await db.select().from(accessRequests).where(eq(accessRequests.id, requestId));
    expect(r).toMatchObject({ status: "approved", decidedByUserId: fx.orgA.userId });
    const audits = await audit("access_request.approved", requestId);
    expect(audits).toHaveLength(1);
    expect(audits[0]!.org).toBe(fx.orgA.organizationId);
    expect(audits[0]!.metadata).toMatchObject({ requestId, role: "author", usPersonAttested: false, outcome: "invited", approvedBy: `admin-${tag}@${domain}` });
  });

  it("gives someone who already has a sign-in a membership at once and tells them", async () => {
    await db.insert(users).values({ id: existing, name: "Existing", email: `bo@${domain}`, emailVerified: new Date() });
    const requestId = await openRequest("bo");
    const res = await approveAccessRequestAction({ requestId, role: "reviewer" });
    expect(res).toEqual({ ok: true, outcome: "member", emailSent: true });
    const [m] = await db
      .select({ role: memberships.role, status: memberships.status })
      .from(memberships)
      .where(and(eq(memberships.organizationId, fx.orgA.organizationId), eq(memberships.userId, existing)));
    expect(m).toEqual({ role: "reviewer", status: "active" });
    expect(sent.approved).toHaveLength(1);
    expect(sent.approved[0]!.to).toBe(`bo@${domain}`);
    expect(sent.invites).toEqual([]);
  });

  it("asks an ITAR environment's admin for the US-person attestation and records it", async () => {
    await db.update(organizations).set({ itarRestricted: true }).where(eq(organizations.id, fx.orgA.organizationId));
    const requestId = await openRequest("ana");
    const refused = await approveAccessRequestAction({ requestId, role: "viewer" });
    expect(refused.ok).toBe(false);
    expect((await db.select({ s: accessRequests.status }).from(accessRequests).where(eq(accessRequests.id, requestId)))[0]!.s).toBe("open");
    expect(await approveAccessRequestAction({ requestId, role: "viewer", attestUsPerson: true })).toMatchObject({ ok: true });
    const [inv] = await db.select({ attested: allowlist.usPersonAttested }).from(allowlist).where(and(eq(allowlist.organizationId, fx.orgA.organizationId), eq(allowlist.email, `ana@${domain}`)));
    expect(inv!.attested).toBe(true);
    expect((await audit("access_request.approved", requestId))[0]!.metadata).toMatchObject({ itarRestricted: true, usPersonAttested: true });
  });

  it("rejects only with a reason, emails it, audits it, and the second admin sees who decided", async () => {
    const requestId = await openRequest("ana");
    expect(await rejectAccessRequestAction({ requestId, reason: "   " })).toMatchObject({ ok: false });
    expect(await rejectAccessRequestAction({ requestId, reason: "x".repeat(501) })).toMatchObject({ ok: false });
    expect(await rejectAccessRequestAction({ requestId, reason: "Contractors are added by their programme lead." })).toEqual({
      ok: true,
      outcome: "rejected",
      emailSent: true,
    });
    expect(sent.rejected).toEqual([{ to: `ana@${domain}`, reason: "Contractors are added by their programme lead." }]);
    expect((await audit("access_request.rejected", requestId))[0]!.metadata).toMatchObject({ requestId, reason: "Contractors are added by their programme lead." });

    actAs(secondAdmin, `second-${tag}@${domain}`, fx.orgA.organizationId);
    expect(await approveAccessRequestAction({ requestId, role: "viewer" })).toEqual({ ok: false, error: `Already decided by Test ${fx.orgA.userId.replace(/-user$/, "")}.` });
    expect(sent.invites).toEqual([]);
  });

  it("cannot be decided from another environment", async () => {
    const requestId = await openRequest("ana");
    actAs(fx.orgB.userId, "b@example.test", fx.orgB.organizationId);
    expect(await approveAccessRequestAction({ requestId, role: "viewer" })).toEqual({ ok: false, error: "Request not found." });
    expect(await rejectAccessRequestAction({ requestId, reason: "No" })).toEqual({ ok: false, error: "Request not found." });
    expect((await db.select({ s: accessRequests.status }).from(accessRequests).where(eq(accessRequests.id, requestId)))[0]!.s).toBe("open");
  });
});
