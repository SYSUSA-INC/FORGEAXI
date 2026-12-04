/**
 * BL-ACCESS-REQUEST phase 2a — company access requests against Postgres
 * (docs/design/BL-ACCESS-REQUEST.md §4): a request is written unconfirmed
 * with no environment; the emailed one-time link confirms it once; only
 * then is it routed by domain, to the single environment that owns it,
 * audited there; a member is told they have access; nobody's domain and
 * a domain two environments claim route nowhere; a second request to the
 * same environment does not open twice; a repeat of a recent rejection
 * closes with the admin's reason.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({
  confirm: [] as { to: string; requestId: string; token: string }[],
  unrouted: [] as string[],
  member: [] as string[],
  rejected: [] as { to: string; reason: string }[],
}));
vi.mock("@/lib/email", () => ({
  sendAccessRequestConfirmEmail: async (o: { to: string; requestId: string; token: string }) => void sent.confirm.push(o),
  sendAccessRequestUnroutedEmail: async (to: string) => void sent.unrouted.push(to),
  sendAccessRequestAlreadyMemberEmail: async (to: string) => void sent.member.push(to),
  sendAccessRequestRejectedEmail: async (o: { to: string; reason: string }) => void sent.rejected.push(o),
  // Phase 2b: the admins' notice when a request reaches them.
  sendEmailTracked: async () => ({ stubbed: true }),
  emailShell: (_t: string, body: string) => body,
}));

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, auditLogs, memberships, organizations, users } from "@/db/schema";
import { validateAccessRequest } from "@/lib/access-request-logic";
import { confirmAccessRequest, submitAccessRequest } from "@/lib/access-requests";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

describe("BL-ACCESS-REQUEST phase 2a — company access requests", () => {
  let fx: TwoTenantFixture;
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const domain = `acme-${tag}.example`;
  const memberId = `ar-member-${tag}`;

  async function ask(email: string) {
    const v = validateAccessRequest({ email, name: "Ana Rivera", jobTitle: "Capture lead", note: "Please add me." });
    if (!v.ok) throw new Error(v.error);
    const { requestId } = await submitAccessRequest({ value: v.value, sourceIp: "203.0.113.9" });
    const mail = sent.confirm.find((m) => m.requestId === requestId);
    return { requestId, token: mail!.token };
  }
  async function row(id: string) {
    const [r] = await db.select().from(accessRequests).where(eq(accessRequests.id, id));
    return r!;
  }

  beforeEach(async () => {
    fx = await createTwoTenants("access-req");
    sent.confirm.length = sent.unrouted.length = sent.member.length = sent.rejected.length = 0;
  });

  afterEach(async () => {
    await db.delete(accessRequests).where(inArray(accessRequests.emailDomain, [domain]));
    await db.delete(users).where(eq(users.id, memberId));
    await fx.cleanup();
  });

  it("writes an unconfirmed request with no environment, and looks nothing up", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    const { requestId } = await ask(`ana@${domain}`);
    const r = await row(requestId);
    expect(r).toMatchObject({ status: "unconfirmed", organizationId: null, email: `ana@${domain}`, via: "form", sourceIp: "203.0.113.9" });
    expect(sent.confirm).toHaveLength(1);
  });

  it("routes a confirmed request to the one environment that owns the domain, once, and audits it there", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    const { requestId, token } = await ask(`ana@${domain}`);

    expect(await confirmAccessRequest({ requestId, token: "wrong" })).toEqual({ ok: false });
    expect((await row(requestId)).status).toBe("unconfirmed");

    expect(await confirmAccessRequest({ requestId, token })).toEqual({ ok: true, decision: "open" });
    const r = await row(requestId);
    expect(r).toMatchObject({ status: "open", organizationId: fx.orgA.organizationId });
    expect(r.confirmedAt).not.toBeNull();
    expect(r.routedAt).not.toBeNull();
    // One use.
    expect(await confirmAccessRequest({ requestId, token })).toEqual({ ok: false });

    const audits = await db
      .select({ org: auditLogs.organizationId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "access_request.routed"), eq(auditLogs.resourceId, requestId)));
    expect(audits).toEqual([{ org: fx.orgA.organizationId, metadata: { requestId, via: "form" } }]);

    // A second request from the same address to the same environment does not open twice.
    const again = await ask(`ana@${domain}`);
    expect(await confirmAccessRequest(again)).toEqual({ ok: true, decision: "duplicate" });
    expect(sent.unrouted).toEqual([]);
  });

  it("tells a member they already have access and opens nothing", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    await db.insert(users).values({ id: memberId, name: "Member", email: `bo@${domain}`, emailVerified: new Date() });
    await db.insert(memberships).values({ userId: memberId, organizationId: fx.orgA.organizationId, role: "viewer", status: "active" });
    const q = await ask(`bo@${domain}`);
    expect(await confirmAccessRequest(q)).toEqual({ ok: true, decision: "already_member" });
    expect(sent.member).toEqual([`bo@${domain}`]);
    expect((await row(q.requestId)).status).toBe("already_member");
  });

  it("closes a domain nobody owns, and holds one two environments claim, with no environment set", async () => {
    const nobody = await ask(`cy@${domain}`);
    expect(await confirmAccessRequest(nobody)).toEqual({ ok: true, decision: "unrouted" });
    expect(sent.unrouted).toEqual([`cy@${domain}`]);
    expect(await row(nobody.requestId)).toMatchObject({ status: "unrouted", organizationId: null });

    await db.update(organizations).set({ emailDomains: [domain] }).where(inArray(organizations.id, [fx.orgA.organizationId, fx.orgB.organizationId]));
    const both = await ask(`di@${domain}`);
    expect(await confirmAccessRequest(both)).toEqual({ ok: true, decision: "held" });
    expect(await row(both.requestId)).toMatchObject({ status: "held", organizationId: null });
    expect(sent.unrouted).toHaveLength(1);
  });

  it("closes a repeat of a rejection from the last 30 days with the admin's reason", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    await db.insert(accessRequests).values({
      email: `ed@${domain}`,
      emailDomain: domain,
      name: "Ed",
      status: "rejected",
      organizationId: fx.orgA.organizationId,
      decidedAt: new Date(Date.now() - 5 * 86_400_000),
      decisionReason: "Not on the bid team",
    });
    const q = await ask(`ed@${domain}`);
    expect(await confirmAccessRequest(q)).toEqual({ ok: true, decision: "refused_recent" });
    expect(sent.rejected).toEqual([{ to: `ed@${domain}`, reason: "Not on the bid team" }]);
    expect(await row(q.requestId)).toMatchObject({ status: "refused_recent", organizationId: fx.orgA.organizationId, decisionReason: "Not on the bid team" });
  });

  it("never routes to a disabled environment", async () => {
    await db.update(organizations).set({ emailDomains: [domain], disabledAt: new Date() }).where(eq(organizations.id, fx.orgA.organizationId));
    const q = await ask(`fa@${domain}`);
    expect(await confirmAccessRequest(q)).toEqual({ ok: true, decision: "unrouted" });
  });
});
