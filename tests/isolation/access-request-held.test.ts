/**
 * BL-ACCESS-REQUEST phase 2b part 2 against Postgres
 * (docs/design/BL-ACCESS-REQUEST.md §4.2, §4.3): a request whose domain
 * two active environments list is held for the platform admins, who see
 * it, route it again once the domains are fixed, or close it, each
 * audited at platform level; the tenant page refuses a domain another
 * active environment already owns; a signed-in person whose verified
 * address belongs to an environment they are not in can ask from the
 * account menu, with no confirmation step, and is routed the same way.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({
  confirm: [] as { to: string; requestId: string; token: string }[],
  unrouted: [] as string[],
  tracked: [] as { to: string; subject: string }[],
}));
const session = vi.hoisted(() => ({ id: "", email: "", organizationId: "" as string | null, ip: `held-test-${Math.random().toString(36).slice(2)}` }));

vi.mock("@/lib/email", () => ({
  sendAccessRequestConfirmEmail: async (o: { to: string; requestId: string; token: string }) => void sent.confirm.push(o),
  sendAccessRequestUnroutedEmail: async (to: string) => void sent.unrouted.push(to),
  sendAccessRequestAlreadyMemberEmail: async () => undefined,
  sendAccessRequestRejectedEmail: async () => undefined,
  sendEmailTracked: async (o: { to: string; subject: string }) => {
    sent.tracked.push(o);
    return { stubbed: false, id: "msg" };
  },
  emailShell: (_t: string, body: string) => body,
  emailConfigured: () => false,
  sendCrossDomainApprovalEmail: async () => undefined,
}));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => ({ id: session.id, email: session.email, name: "Person", isSuperadmin: false, organizationId: session.organizationId }),
  requireSuperadmin: async () => ({ id: session.id, email: session.email, name: "Platform", isSuperadmin: true, organizationId: session.organizationId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": session.ip }) }));
vi.mock("@/lib/notification-dispatcher", () => ({ dispatchTriggerEvent: async () => undefined }));

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, auditLogs, memberships, organizations, users } from "@/db/schema";
import { validateAccessRequest } from "@/lib/access-request-logic";
import { canRequestCompanyAccess, confirmAccessRequest, listHeldAccessRequests, submitAccessRequest } from "@/lib/access-requests";
import { decideHeldAccessRequestAction } from "@/app/(app)/admin/access-request-actions";
import { setTenantDomainsAction } from "@/app/(app)/admin/orgs/[id]/actions";
import { requestCompanyAccessAction } from "@/app/(app)/account-access-actions";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

describe("BL-ACCESS-REQUEST phase 2b part 2 — held requests, the domain check, asking while signed in", () => {
  let fx: TwoTenantFixture;
  const tag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const domain = `held-${tag}.example`;
  const person = `arheld-person-${tag}`;

  async function confirmedRequest(local: string) {
    const v = validateAccessRequest({ email: `${local}@${domain}`, name: "Ana Rivera" });
    if (!v.ok) throw new Error(v.error);
    const { requestId } = await submitAccessRequest({ value: v.value, sourceIp: "203.0.113.9" });
    const token = sent.confirm.find((m) => m.requestId === requestId)!.token;
    return { requestId, result: await confirmAccessRequest({ requestId, token }) };
  }
  async function statusOf(requestId: string) {
    const [r] = await db
      .select({ status: accessRequests.status, org: accessRequests.organizationId, via: accessRequests.via })
      .from(accessRequests)
      .where(eq(accessRequests.id, requestId));
    return r!;
  }
  async function audit(action: string, resourceId: string) {
    return db
      .select({ org: auditLogs.organizationId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, action), eq(auditLogs.resourceId, resourceId)));
  }

  beforeEach(async () => {
    fx = await createTwoTenants("access-held");
    for (const k of Object.keys(sent) as (keyof typeof sent)[]) sent[k].length = 0;
    session.id = fx.orgB.userId;
    session.email = "platform@example.test";
    session.organizationId = fx.orgB.organizationId;
  });

  afterEach(async () => {
    await db.delete(accessRequests).where(eq(accessRequests.emailDomain, domain));
    await db.delete(users).where(inArray(users.id, [person]));
    await fx.cleanup();
  });

  it("holds a request two environments claim; Route again refuses until the domains are fixed, then reaches the one owner", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(inArray(organizations.id, [fx.orgA.organizationId, fx.orgB.organizationId]));
    const { requestId, result } = await confirmedRequest("ana");
    expect(result).toEqual({ ok: true, decision: "held" });

    const held = (await listHeldAccessRequests()).find((r) => r.id === requestId);
    expect(held?.claimants.map((c) => c.id).sort()).toEqual([fx.orgA.organizationId, fx.orgB.organizationId].sort());

    const still = await decideHeldAccessRequestAction({ requestId, action: "route" });
    expect(still.ok).toBe(false);
    expect((await statusOf(requestId)).status).toBe("held");

    await db.update(organizations).set({ emailDomains: [] }).where(eq(organizations.id, fx.orgB.organizationId));
    expect(await decideHeldAccessRequestAction({ requestId, action: "route" })).toEqual({ ok: true, decision: "open" });
    expect(await statusOf(requestId)).toMatchObject({ status: "open", org: fx.orgA.organizationId });
    expect(await audit("access_request.routed", requestId)).toEqual([
      expect.objectContaining({ org: fx.orgA.organizationId, metadata: expect.objectContaining({ afterHold: true }) }),
    ]);
    // Platform level: in the platform admin's own environment, not the tenant's.
    expect(await audit("access_request.held_rerouted", requestId)).toEqual([
      expect.objectContaining({ org: fx.orgB.organizationId, metadata: expect.objectContaining({ outcome: "open", platformLevel: true }) }),
    ]);
    expect((await listHeldAccessRequests()).some((r) => r.id === requestId)).toBe(false);
  });

  it("Close ends a held request as unrouted, emails the person, and cannot be done twice", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(inArray(organizations.id, [fx.orgA.organizationId, fx.orgB.organizationId]));
    const { requestId } = await confirmedRequest("ben");
    expect(await decideHeldAccessRequestAction({ requestId, action: "close" })).toEqual({ ok: true, decision: "closed" });
    expect(await statusOf(requestId)).toMatchObject({ status: "unrouted", org: null });
    expect(sent.unrouted).toEqual([`ben@${domain}`]);
    expect(await audit("access_request.held_closed", requestId)).toHaveLength(1);
    expect((await decideHeldAccessRequestAction({ requestId, action: "close" })).ok).toBe(false);
  });

  it("the tenant page refuses a domain another active environment owns, and allows it once that one is disabled", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    const refused = await setTenantDomainsAction({ organizationId: fx.orgB.organizationId, emailDomains: domain, approvedExternalDomains: "" });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toContain(domain);

    // A domain the tenant already lists keeps saving (fixing a shared domain is not blocked).
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgB.organizationId));
    expect((await setTenantDomainsAction({ organizationId: fx.orgB.organizationId, emailDomains: domain, approvedExternalDomains: "" })).ok).toBe(true);

    await db.update(organizations).set({ emailDomains: [] }).where(eq(organizations.id, fx.orgB.organizationId));
    await db.update(organizations).set({ disabledAt: new Date() }).where(eq(organizations.id, fx.orgA.organizationId));
    expect((await setTenantDomainsAction({ organizationId: fx.orgB.organizationId, emailDomains: domain, approvedExternalDomains: "" })).ok).toBe(true);
    await db.update(organizations).set({ disabledAt: null }).where(eq(organizations.id, fx.orgA.organizationId));
  });

  it("a signed-in person whose company is on ForgeAXI asks from the menu: no confirmation, routed, same sentence", async () => {
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    await db.insert(users).values({ id: person, name: "Cara Diaz", email: `cara@${domain}`, emailVerified: new Date() });
    await db.insert(memberships).values({ userId: person, organizationId: fx.orgB.organizationId, role: "viewer", status: "active" });
    expect(await canRequestCompanyAccess(person)).toBe(true);

    session.id = person;
    session.email = `cara@${domain}`;
    const res = await requestCompanyAccessAction();
    expect(res).toEqual({ ok: true, message: expect.stringContaining("If your company uses ForgeAXI") });
    expect(sent.confirm).toHaveLength(0);
    const [row] = await db
      .select({ id: accessRequests.id, status: accessRequests.status, org: accessRequests.organizationId, via: accessRequests.via })
      .from(accessRequests)
      .where(eq(accessRequests.email, `cara@${domain}`));
    expect(row).toMatchObject({ status: "open", org: fx.orgA.organizationId, via: "signed_in" });
    expect(await audit("access_request.routed", row!.id)).toHaveLength(1);

    // Once a member there, the menu no longer offers it.
    await db.insert(memberships).values({ userId: person, organizationId: fx.orgA.organizationId, role: "viewer", status: "active" });
    expect(await canRequestCompanyAccess(person)).toBe(false);
  });

  it("the menu item stays hidden for an unverified address or a domain no environment lists", async () => {
    await db.insert(users).values({ id: person, name: "Cara Diaz", email: `cara@${domain}`, emailVerified: null });
    await db.update(organizations).set({ emailDomains: [domain] }).where(eq(organizations.id, fx.orgA.organizationId));
    expect(await canRequestCompanyAccess(person)).toBe(false);
    await db.update(users).set({ emailVerified: new Date() }).where(eq(users.id, person));
    await db.update(organizations).set({ emailDomains: [] }).where(eq(organizations.id, fx.orgA.organizationId));
    expect(await canRequestCompanyAccess(person)).toBe(false);
  });
});
