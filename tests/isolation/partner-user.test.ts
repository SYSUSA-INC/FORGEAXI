/**
 * BL-ACCESS-REQUEST phase 3a — partner users (docs/design/BL-ACCESS-REQUEST.md
 * §7.1 to §7.3, tests §8), against Postgres, two tenants:
 *
 * - deny by default: a partner user is refused by requireAuth, and so by
 *   requireCurrentOrg and every gate built on it, and the refusal is
 *   recorded; a sweep calls every exported server action under the app as
 *   a partner user and none succeeds;
 * - requirePartnerOpportunity admits only an active grant in the session's
 *   environment, and a revoked grant closes at once;
 * - Make partner user: an admin's is granted at once (no platform hold),
 *   anyone else's waits for an admin, who approves or rejects with a
 *   reason (audited, the asker told); the plan's allowance is enforced, a
 *   super admin's per-customer number overrides it, and partner users are
 *   not team seats; nothing crosses tenants.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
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
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), emailConfigured: () => false }));

import { db } from "@/db";
import { allowlist, auditLogs, companies, memberships, notifications, opportunityPartnerMembers, users } from "@/db/schema";
import { requireCurrentOrg, requirePartnerOpportunity, requirePartnerUser } from "@/lib/auth-helpers";
import { addPartnerCandidate } from "@/lib/capture-store";
import { decidePartnerRequest, listPartnerMembers, listPartnerWork, partnerAllowance, requestPartnerUser, revokePartnerUser, setPartnerAllowanceOverride } from "@/lib/partner-users";
import { getActiveMembershipCount } from "@/lib/subscription-gates";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;
let partnerId: string;
let tier: { cleanup: () => Promise<void> };
const TAG = Date.now().toString(36);
const PARTNER = `partner-${TAG}`;
const PARTNER_EMAIL = `${PARTNER}@alpha-partner.test`;
const ASKER = `asker-${TAG}`;

function signedInAsPartner(organizationId: string) {
  authMock.mockResolvedValue({ user: { id: PARTNER, email: PARTNER_EMAIL, isSuperadmin: false, organizationId, role: "partner", mfa: "ok", pid: null } });
}
const admin = () => ({ userId: fx.orgA.userId, email: "admin@a.test", name: "Ada Admin" });
const asker = () => ({ userId: ASKER, email: `${ASKER}@a.test`, name: "Sam Seller" });
const base = () => ({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId });

beforeEach(async () => {
  fx = await createTwoTenants("partner-user");
  tier = await createTierAndSubscribe({ organizationId: fx.orgA.organizationId, slug: `pu-${TAG}-${Math.random().toString(36).slice(2, 6)}`, name: "PU", quotas: { partnerUsersIncluded: 2, seatsIncluded: 5 } });
  await db.insert(users).values([
    { id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() },
    { id: ASKER, email: `${ASKER}@a.test`, emailVerified: new Date() },
  ]);
  await db.insert(memberships).values({ userId: ASKER, organizationId: fx.orgA.organizationId, role: "capture", status: "active" });
  const [co] = await db
    .insert(companies)
    .values({ organizationId: fx.orgA.organizationId, name: "Alpha Partner", relationship: "teaming_partner", email: PARTNER_EMAIL, contactName: "Pat" })
    .returning({ id: companies.id });
  const added = await addPartnerCandidate({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, companyId: co!.id, actor: { userId: fx.orgA.userId } });
  partnerId = added.ok ? added.id : "";
});

afterEach(async () => {
  await tier.cleanup();
  await fx.cleanup();
  await db.delete(users).where(eq(users.id, PARTNER));
  await db.delete(users).where(eq(users.id, ASKER));
  authMock.mockReset();
});

describe("deny by default", () => {
  it("refuses a partner user at requireCurrentOrg, records it, and sends them to the Partner workspace", async () => {
    signedInAsPartner(fx.orgA.organizationId);
    await expect(requireCurrentOrg()).rejects.toThrow("REDIRECT:/partner-work");
    const rows = await db.select({ resourceId: auditLogs.resourceId }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "auth_denied")));
    expect(rows.map((r) => r.resourceId)).toContain("partner_user");
  });

  it("lets a partner user into the Partner workspace gate, and nobody else", async () => {
    signedInAsPartner(fx.orgA.organizationId);
    expect((await requirePartnerUser()).email).toBe(PARTNER_EMAIL);
    authMock.mockResolvedValue({ user: { id: ASKER, email: `${ASKER}@a.test`, isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "capture", mfa: "ok", pid: null } });
    await expect(requirePartnerUser()).rejects.toThrow("REDIRECT:/");
  });

  it("no exported server action under the app succeeds for a partner user", async () => {
    signedInAsPartner(fx.orgA.organizationId);
    const root = join(process.cwd(), "src/app/(app)");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && /^\s*["']use server["']/.test(readFileSync(p, "utf8"))) files.push(p);
      }
    };
    walk(root);
    expect(files.length).toBeGreaterThan(50);
    const succeeded: string[] = [];
    let called = 0;
    for (const file of files) {
      const mod = (await import(file)) as Record<string, unknown>;
      for (const [name, fn] of Object.entries(mod)) {
        if (typeof fn !== "function") continue;
        called += 1;
        try {
          const out = await (fn as (...a: unknown[]) => Promise<unknown>)(fx.orgA.opportunityId, fx.orgA.opportunityId, fx.orgA.opportunityId);
          // A refusal before the gate (bad input) is fine; any success is not.
          const refused = out && typeof out === "object" && "ok" in out && (out as { ok: unknown }).ok === false;
          if (!refused) succeeded.push(`${file.replace(root, "")}#${name}`);
        } catch {
          // The gate's redirect, or a throw on bad input: refused either way.
        }
      }
    }
    expect(called).toBeGreaterThan(200);
    // Allowed: they read or change no company data.
    const NO_COMPANY_DATA = new Set([
      "/companies/actions.ts#listCompaniesSorted", // an empty placeholder
      "/proposals/[id]/sections/ai/actions.ts#plainifyAction", // formats the text it is given
      "/settings/security/actions.ts#beginPasskeyRegistrationAction", // the person's own sign-in security
    ]);
    expect(succeeded.filter((s) => !NO_COMPANY_DATA.has(s))).toEqual([]);
  }, 120_000);
});

describe("Make partner user", () => {
  it("an admin's is granted at once: an invitation with the Partner role, no platform hold, and the grant", async () => {
    await db.delete(users).where(eq(users.id, PARTNER)); // no ForgeAXI sign-in yet
    const res = await requestPartnerUser({ ...base(), email: PARTNER_EMAIL.toUpperCase(), name: "Pat", actor: admin(), isAdmin: true });
    expect(res).toMatchObject({ ok: true });
    expect(res.ok && res.inviteUrl).toBeTruthy();
    const [inv] = await db.select().from(allowlist).where(and(eq(allowlist.organizationId, fx.orgA.organizationId), eq(allowlist.email, PARTNER_EMAIL)));
    expect(inv).toMatchObject({ role: "partner", crossDomain: false, platformApprovedAt: null });
    const listed = (await listPartnerMembers(fx.orgA.organizationId, fx.orgA.opportunityId)).get(partnerId) ?? [];
    expect(listed.map((m) => [m.email, m.status, m.signedUp])).toEqual([[PARTNER_EMAIL, "active", false]]);
    const audit = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "partner_user.grant")));
    expect(audit).toHaveLength(1);
  });

  it("an existing ForgeAXI sign-in gets the membership directly; the grant opens the opportunity, and a revoke closes it at once", async () => {
    expect(await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "Pat", actor: admin(), isAdmin: true })).toMatchObject({ ok: true });
    const [m] = await db.select({ role: memberships.role }).from(memberships).where(and(eq(memberships.userId, PARTNER), eq(memberships.organizationId, fx.orgA.organizationId)));
    expect(m?.role).toBe("partner");
    signedInAsPartner(fx.orgA.organizationId);
    expect((await requirePartnerOpportunity(fx.orgA.opportunityId)).partnerId).toBe(partnerId);
    expect((await listPartnerWork(fx.orgA.organizationId, { email: PARTNER_EMAIL })).map((w) => [w.title !== "", w.partnerName])).toEqual([[true, "Alpha Partner"]]);
    // Another environment's opportunity, or one not granted: refused and recorded.
    await expect(requirePartnerOpportunity(fx.orgB.opportunityId)).rejects.toThrow("REDIRECT:/partner-work");
    const [row] = await db.select({ id: opportunityPartnerMembers.id }).from(opportunityPartnerMembers).where(eq(opportunityPartnerMembers.organizationId, fx.orgA.organizationId));
    expect(await revokePartnerUser({ organizationId: fx.orgB.organizationId, memberId: row!.id, actor: admin() })).toMatchObject({ ok: false });
    expect(await revokePartnerUser({ organizationId: fx.orgA.organizationId, memberId: row!.id, actor: admin() })).toMatchObject({ ok: true });
    await expect(requirePartnerOpportunity(fx.orgA.opportunityId)).rejects.toThrow("REDIRECT:/partner-work");
    expect(await listPartnerWork(fx.orgA.organizationId, { email: PARTNER_EMAIL })).toEqual([]);
  });

  it("a teammate's waits for an admin, who is told; nothing reaches the partner until approved", async () => {
    const res = await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "Pat", actor: asker(), isAdmin: false });
    expect(res).toMatchObject({ ok: true });
    expect(await db.select().from(memberships).where(and(eq(memberships.userId, PARTNER), eq(memberships.organizationId, fx.orgA.organizationId)))).toHaveLength(0);
    const notes = await db.select({ recipient: notifications.recipientUserId, link: notifications.linkPath }).from(notifications).where(eq(notifications.organizationId, fx.orgA.organizationId));
    expect(notes).toEqual([{ recipient: fx.orgA.userId, link: `/opportunities/${fx.orgA.opportunityId}/partners` }]);
    expect(await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "", actor: asker(), isAdmin: false })).toMatchObject({ ok: false });
    const [row] = await db.select({ id: opportunityPartnerMembers.id }).from(opportunityPartnerMembers).where(eq(opportunityPartnerMembers.organizationId, fx.orgA.organizationId));
    expect(await decidePartnerRequest({ organizationId: fx.orgB.organizationId, memberId: row!.id, approve: true, actor: admin() })).toMatchObject({ ok: false });
    expect(await decidePartnerRequest({ organizationId: fx.orgA.organizationId, memberId: row!.id, approve: true, actor: admin() })).toMatchObject({ ok: true });
    signedInAsPartner(fx.orgA.organizationId);
    expect((await requirePartnerOpportunity(fx.orgA.opportunityId)).partnerId).toBe(partnerId);
  });

  it("a rejection needs a reason, which is audited and sent to the teammate who asked", async () => {
    await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "Pat", actor: asker(), isAdmin: false });
    const [row] = await db.select({ id: opportunityPartnerMembers.id }).from(opportunityPartnerMembers).where(eq(opportunityPartnerMembers.organizationId, fx.orgA.organizationId));
    expect(await decidePartnerRequest({ organizationId: fx.orgA.organizationId, memberId: row!.id, approve: false, reason: " ", actor: admin() })).toMatchObject({ ok: false });
    expect(await decidePartnerRequest({ organizationId: fx.orgA.organizationId, memberId: row!.id, approve: false, reason: "Not cleared yet", actor: admin() })).toMatchObject({ ok: true });
    const [audit] = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "partner_user.reject")));
    expect(audit?.metadata).toMatchObject({ reason: "Not cleared yet" });
    const told = await db.select({ body: notifications.body }).from(notifications).where(and(eq(notifications.organizationId, fx.orgA.organizationId), eq(notifications.recipientUserId, ASKER)));
    expect(told[0]?.body).toContain("Not cleared yet");
  });

  it("refuses someone on the team, and a partner from another tenant's opportunity", async () => {
    expect(await requestPartnerUser({ ...base(), email: `${ASKER}@a.test`, name: "", actor: admin(), isAdmin: true })).toEqual({ ok: false, error: "That address belongs to someone on your team." });
    expect(await requestPartnerUser({ ...base(), organizationId: fx.orgB.organizationId, email: PARTNER_EMAIL, name: "", actor: admin(), isAdmin: true })).toMatchObject({ ok: false });
  });
});

describe("the partner-user allowance", () => {
  it("is the plan's number, overridden per customer by a super admin, and partner users are not seats", async () => {
    const seatsBefore = await getActiveMembershipCount(fx.orgA.organizationId);
    await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "", actor: admin(), isAdmin: true });
    await requestPartnerUser({ ...base(), email: `two-${TAG}@alpha-partner.test`, name: "", actor: admin(), isAdmin: true });
    expect(await getActiveMembershipCount(fx.orgA.organizationId)).toBe(seatsBefore);
    expect(await partnerAllowance(fx.orgA.organizationId)).toEqual({ used: 2, limit: 2 });
    const third = await requestPartnerUser({ ...base(), email: `three-${TAG}@alpha-partner.test`, name: "", actor: admin(), isAdmin: true });
    expect(third).toMatchObject({ ok: false });
    expect(!third.ok && third.error).toContain("All 2 partner users");

    expect(await setPartnerAllowanceOverride({ organizationId: fx.orgA.organizationId, value: 3, note: "", actor: admin() })).toMatchObject({ ok: false });
    expect(await setPartnerAllowanceOverride({ organizationId: fx.orgA.organizationId, value: 3, note: "Pilot, no charge", actor: admin() })).toEqual({ ok: true });
    expect((await partnerAllowance(fx.orgA.organizationId)).limit).toBe(3);
    expect(await requestPartnerUser({ ...base(), email: `three-${TAG}@alpha-partner.test`, name: "", actor: admin(), isAdmin: true })).toMatchObject({ ok: true });
    const [audit] = await db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "admin.partner_allowance.update")));
    expect(audit?.metadata).toMatchObject({ from: null, to: 3, note: "Pilot, no charge" });

    expect(await setPartnerAllowanceOverride({ organizationId: fx.orgA.organizationId, value: null, note: "Back to plan", actor: admin() })).toEqual({ ok: true });
    expect((await partnerAllowance(fx.orgA.organizationId)).limit).toBe(2);
  });

  it("a plan with none included refuses", async () => {
    expect(await setPartnerAllowanceOverride({ organizationId: fx.orgA.organizationId, value: 0, note: "Off", actor: admin() })).toEqual({ ok: true });
    const res = await requestPartnerUser({ ...base(), email: PARTNER_EMAIL, name: "", actor: admin(), isAdmin: true });
    expect(!res.ok && res.error).toContain("includes no partner users");
  });
});
