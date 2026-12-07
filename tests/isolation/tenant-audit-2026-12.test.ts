/**
 * BL-TENANT-AUDIT 2026-12 (docs/audits/10-multi-tenant-firewall-2026-12.md),
 * against Postgres, two tenants:
 *
 * - C-1: removing a person from an environment closes every partner grant
 *   they held there, so making them a partner user again later does not
 *   reopen old opportunities;
 * - C-2: an ITAR-restricted environment gives a partner user access only
 *   with the US-person attestation, which is stored with the person;
 * - C-3: partner users are not the team (pickers, reviewers, recipients);
 * - C-4 / S-2: an owner, lead or reviewer id from another environment, or a
 *   partner user's, is refused before it is stored;
 * - R-9: "Resend verification" reaches its route when signed out.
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
vi.mock("@/lib/email", async (orig) => ({ ...(await orig<typeof import("@/lib/email")>()), emailConfigured: () => false }));

import { db } from "@/db";
import { allowlist, auditLogs, companies, memberships, opportunities, opportunityPartnerMembers, organizations, users } from "@/db/schema";
import { addPartnerCandidate } from "@/lib/capture-store";
import { findPartnerGrant, requestPartnerUser } from "@/lib/partner-users";
import { listPlanMembers } from "@/lib/plan-store";
import { notTeamMembers, teamMemberIds } from "@/lib/team-members";
import { removeMemberAction } from "@/app/(app)/users/actions";
import { updateOpportunityAction } from "@/app/(app)/opportunities/actions";
import { authConfig } from "@/auth.config";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;
let partnerId: string;
let tier: { cleanup: () => Promise<void> };
const TAG = Date.now().toString(36);
const PARTNER = `audit-partner-${TAG}`;
const PARTNER_EMAIL = `${PARTNER}@alpha-partner.test`;

const admin = () => ({ userId: fx.orgA.userId, email: "admin@a.test", name: "Ada Admin" });
function signedInAsAdminA() {
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
}
const makePartner = (attestUsPerson = false) =>
  requestPartnerUser({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId, email: PARTNER_EMAIL, name: "Pat", actor: admin(), isAdmin: true, attestUsPerson });

beforeEach(async () => {
  fx = await createTwoTenants("tenant-audit");
  tier = await createTierAndSubscribe({ organizationId: fx.orgA.organizationId, slug: `ta-${TAG}-${Math.random().toString(36).slice(2, 6)}`, name: "TA", quotas: { partnerUsersIncluded: 3, seatsIncluded: 5 } });
  await db.insert(users).values({ id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() });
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
  authMock.mockReset();
});

describe("C-1: removal closes partner grants", () => {
  it("revokes every grant of a removed person and audits it", async () => {
    expect((await makePartner()).ok).toBe(true);
    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { email: PARTNER_EMAIL })).not.toBeNull();

    signedInAsAdminA();
    expect(await removeMemberAction(PARTNER)).toEqual({ ok: true });

    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { email: PARTNER_EMAIL })).toBeNull();
    const [grant] = await db.select({ status: opportunityPartnerMembers.status }).from(opportunityPartnerMembers).where(and(eq(opportunityPartnerMembers.organizationId, fx.orgA.organizationId), eq(opportunityPartnerMembers.email, PARTNER_EMAIL)));
    expect(grant?.status).toBe("revoked");
    const audits = await db.select({ action: auditLogs.action }).from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "partner_user.revoke_all")));
    expect(audits).toHaveLength(1);
  });
});

describe("C-2: ITAR attestation for partner users", () => {
  it("refuses without the attestation and stores it when given", async () => {
    await db.update(organizations).set({ itarRestricted: true }).where(eq(organizations.id, fx.orgA.organizationId));
    const refused = await makePartner(false);
    expect(refused.ok).toBe(false);
    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { email: PARTNER_EMAIL })).toBeNull();

    expect((await makePartner(true)).ok).toBe(true);
    const [m] = await db.select({ attested: memberships.usPersonAttested }).from(memberships).where(and(eq(memberships.organizationId, fx.orgA.organizationId), eq(memberships.userId, PARTNER)));
    expect(m?.attested).toBe(true);
  });

  it("stores the attestation on the invitation of someone with no sign-in yet", async () => {
    await db.update(organizations).set({ itarRestricted: true }).where(eq(organizations.id, fx.orgA.organizationId));
    await db.delete(users).where(eq(users.id, PARTNER));
    expect((await makePartner(true)).ok).toBe(true);
    const [invite] = await db.select({ attested: allowlist.usPersonAttested }).from(allowlist).where(and(eq(allowlist.organizationId, fx.orgA.organizationId), eq(allowlist.email, PARTNER_EMAIL)));
    expect(invite?.attested).toBe(true);
  });
});

describe("C-3 / C-4: partner users and other environments are not the team", () => {
  it("keeps partner users out of the person pickers and the team checks", async () => {
    expect((await makePartner()).ok).toBe(true);
    const picker = await listPlanMembers(fx.orgA.organizationId);
    expect(picker.map((p) => p.id)).toContain(fx.orgA.userId);
    expect(picker.map((p) => p.id)).not.toContain(PARTNER);
    const team = await teamMemberIds(fx.orgA.organizationId, [fx.orgA.userId, PARTNER, fx.orgB.userId]);
    expect([...team]).toEqual([fx.orgA.userId]);
    expect(await notTeamMembers(fx.orgA.organizationId, [fx.orgA.userId, null, ""])).toBeNull();
    expect(await notTeamMembers(fx.orgA.organizationId, [PARTNER])).not.toBeNull();
  });

  it("refuses an opportunity owner from another environment", async () => {
    signedInAsAdminA();
    const res = await updateOpportunityAction(fx.orgA.opportunityId, { title: "Renamed", ownerUserId: fx.orgB.userId });
    expect(res.ok).toBe(false);
    const [opp] = await db.select({ title: opportunities.title, owner: opportunities.ownerUserId }).from(opportunities).where(eq(opportunities.id, fx.orgA.opportunityId));
    expect(opp?.owner).not.toBe(fx.orgB.userId);
    expect(opp?.title).not.toBe("Renamed");

    expect((await updateOpportunityAction(fx.orgA.opportunityId, { title: "Renamed", ownerUserId: fx.orgA.userId })).ok).toBe(true);
  });
});

describe("R-9: the signed-out allow-list", () => {
  it("lets a signed-out visitor reach resend-verification, and still guards the app", () => {
    const authorized = authConfig.callbacks.authorized as (a: { auth: null; request: { nextUrl: URL } }) => unknown;
    const at = (path: string) => authorized({ auth: null, request: { nextUrl: new URL(`https://forge.test${path}`) } });
    expect(at("/api/resend-verification")).toBe(true);
    expect(at("/api/forgot-password")).toBe(true);
    expect(at("/opportunities")).toBe(false);
  });
});
