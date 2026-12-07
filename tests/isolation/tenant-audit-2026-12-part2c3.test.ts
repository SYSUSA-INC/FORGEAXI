/**
 * BL-TENANT-AUDIT 2026-12 part 2c-3 (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2, C-11), against Postgres, two tenants: a partner grant belongs to
 * the account it was given to, not to whoever holds the address.
 *
 * - a grant given to an address before the person has a sign-in opens
 *   for the account that signs up with it, and is then tied to it;
 * - a grant tied to an account does not open for another account that
 *   claims the same address;
 * - deleting an account closes its partner grants everywhere, so the
 *   address does not reopen them for whoever signs up with it next.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";

vi.mock("@/auth", () => ({ auth: vi.fn(), signOut: vi.fn(), signIn: vi.fn() }));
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
import { auditLogs, companies, memberships, opportunityPartnerMembers, users } from "@/db/schema";
import { addPartnerCandidate } from "@/lib/capture-store";
import { findPartnerGrant, listPartnerWork, requestPartnerUser } from "@/lib/partner-users";
import { deleteUserAccount } from "@/lib/account-hygiene";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;
let partnerId: string;
let tier: { cleanup: () => Promise<void> };
const TAG = Date.now().toString(36);
const PARTNER = `c11-partner-${TAG}`;
const OTHER = `c11-other-${TAG}`;
const PARTNER_EMAIL = `${PARTNER}@alpha-partner.test`;

const admin = () => ({ userId: fx.orgA.userId, email: "admin@a.test", name: "Ada Admin" });
const makePartner = () =>
  requestPartnerUser({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, partnerId, email: PARTNER_EMAIL, name: "Pat", actor: admin(), isAdmin: true });
const grantRow = async () =>
  (await db.select().from(opportunityPartnerMembers).where(and(eq(opportunityPartnerMembers.organizationId, fx.orgA.organizationId), eq(opportunityPartnerMembers.email, PARTNER_EMAIL))))[0];

beforeEach(async () => {
  fx = await createTwoTenants("tenant-audit-2c3");
  tier = await createTierAndSubscribe({ organizationId: fx.orgA.organizationId, slug: `c11-${TAG}-${Math.random().toString(36).slice(2, 6)}`, name: "C11", quotas: { partnerUsersIncluded: 3, seatsIncluded: 5 } });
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
  await db.delete(users).where(inArray(users.id, [PARTNER, OTHER]));
});

describe("C-11: a grant is the account's, not the address's", () => {
  it("a grant given before the sign-in exists opens for the account that signs up with the address, and is then tied to it", async () => {
    expect((await makePartner()).ok).toBe(true);
    expect((await grantRow())?.userId).toBeNull();

    await db.insert(users).values({ id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() });
    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { userId: PARTNER, email: PARTNER_EMAIL })).not.toBeNull();
    expect((await grantRow())?.userId).toBe(PARTNER);
    expect((await listPartnerWork(fx.orgA.organizationId, { userId: PARTNER, email: PARTNER_EMAIL })).length).toBe(1);
  });

  it("a grant tied to one account does not open for another account presenting the same address", async () => {
    await db.insert(users).values({ id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() });
    expect((await makePartner()).ok).toBe(true);
    expect((await grantRow())?.userId).toBe(PARTNER);

    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { userId: OTHER, email: PARTNER_EMAIL })).toBeNull();
    expect(await listPartnerWork(fx.orgA.organizationId, { userId: OTHER, email: PARTNER_EMAIL })).toEqual([]);
    // The holder itself still gets in.
    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { userId: PARTNER, email: PARTNER_EMAIL })).not.toBeNull();
  });

  it("deleting the account closes its grants, so a new sign-in with the same address does not reopen them", async () => {
    await db.insert(users).values({ id: PARTNER, email: PARTNER_EMAIL, emailVerified: new Date() });
    expect((await makePartner()).ok).toBe(true);

    const res = await deleteUserAccount({ userId: PARTNER, actor: { id: fx.orgB.userId, email: "staff@forge.test", organizationId: null }, deleteSoleWorkspaces: false });
    expect(res.ok).toBe(true);
    const row = await grantRow();
    expect(row?.status).toBe("revoked");
    expect(row?.userId).toBeNull();
    const audits = await db
      .select({ metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "partner_user.revoke_all")));
    expect(audits.map((a) => (a.metadata as { reason?: string }).reason)).toEqual(["account_deleted"]);

    // Someone signs up with the address and is made a partner user here again.
    await db.insert(users).values({ id: OTHER, email: PARTNER_EMAIL, emailVerified: new Date() });
    await db.insert(memberships).values({ userId: OTHER, organizationId: fx.orgA.organizationId, role: "partner", status: "active" });
    expect(await findPartnerGrant(fx.orgA.organizationId, fx.orgA.opportunityId, { userId: OTHER, email: PARTNER_EMAIL })).toBeNull();
    expect(await listPartnerWork(fx.orgA.organizationId, { userId: OTHER, email: PARTNER_EMAIL })).toEqual([]);
  });
});
