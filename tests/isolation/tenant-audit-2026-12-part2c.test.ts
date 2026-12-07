/**
 * BL-TENANT-AUDIT part 2c (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2), hygiene, against Postgres, two tenants:
 *
 * - C-9: the public review link's submission scopes every statement after
 *   the token lookup by the token row's organization, and claims the review
 *   in one statement, so a second submission of the same link is refused;
 * - C-10: the super admin's role change keeps a partner user a partner;
 * - C-16: adding and removing a proposal section are audited;
 * - C-17: member actions (tenant admin and super admin) and a partner
 *   request's rejection write no audit row when nothing matched.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes, createHash } from "crypto";
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { auditLogs, memberships, opportunities, opportunityActivities, opportunityReviewRequests, proposalSections, users } from "@/db/schema";
import { submitOpportunityReviewAction } from "@/app/(app)/opportunities/[id]/review/actions";
import { changeMemberRoleAction, removeMemberAction, revokeInviteAction, setMemberStatusAction } from "@/app/(app)/users/actions";
import {
  superadminChangeMemberRoleAction,
  superadminRemoveMemberAction,
  superadminRevokeInviteAction,
  superadminSetMembershipStatusAction,
} from "@/app/(app)/admin/orgs/[id]/users/actions";
import { addCustomSectionAction, removeSectionAction } from "@/app/(app)/proposals/actions";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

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
vi.mock("@/lib/email", async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  const stubbed: Record<string, unknown> = {};
  for (const k of Object.keys(real)) stubbed[k] = typeof real[k] === "function" ? vi.fn(async () => ({ ok: true })) : real[k];
  return stubbed;
});

let fx: TwoTenantFixture;
const extraUsers: string[] = [];
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function signInAs(userId: string, organizationId: string, opts: { superadmin?: boolean } = {}) {
  authMock.mockResolvedValue({
    user: { id: userId, email: `${userId}@x.test`, isSuperadmin: opts.superadmin === true, organizationId, role: "admin", mfa: "ok", pid: null },
  });
}

async function addMember(organizationId: string, role: string): Promise<string> {
  const id = `audit2c-${randomBytes(6).toString("hex")}`;
  await db.insert(users).values({ id, name: id, email: `${id}@x.test`, emailVerified: new Date() });
  await db.insert(memberships).values({ userId: id, organizationId, role: role as "viewer", status: "active" });
  extraUsers.push(id);
  return id;
}

async function auditCount(organizationId: string, actions: string[]) {
  const rows = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(and(eq(auditLogs.organizationId, organizationId), inArray(auditLogs.action, actions)));
  return rows.length;
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2c");
  signInAs(fx.orgA.userId, fx.orgA.organizationId);
});

afterEach(async () => {
  await fx.cleanup();
  if (extraUsers.length) await db.delete(users).where(inArray(users.id, extraUsers.splice(0)));
  authMock.mockReset();
});

describe("C-9: the review link's submission stays inside the token row's organization", () => {
  async function reviewRow(organizationId: string, opportunityId: string) {
    const raw = randomBytes(24).toString("base64url");
    await db.insert(opportunityReviewRequests).values({
      organizationId,
      opportunityId,
      reviewerEmail: "rev@x.test",
      token: sha(raw),
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    return raw;
  }

  it("a request row of one organization never moves another organization's opportunity", async () => {
    await db.update(opportunities).set({ stage: "identified" }).where(eq(opportunities.id, fx.orgA.opportunityId));
    // A row whose organization does not own the opportunity it names.
    const raw = await reviewRow(fx.orgB.organizationId, fx.orgA.opportunityId);
    expect(await submitOpportunityReviewAction({ token: raw, recommendation: "bid" })).toEqual({ ok: true });
    const [opp] = await db.select({ stage: opportunities.stage }).from(opportunities).where(eq(opportunities.id, fx.orgA.opportunityId));
    expect(opp?.stage).toBe("identified");
    // Nor writes on its timeline (part 2d-1).
    const acts = await db.select({ id: opportunityActivities.id }).from(opportunityActivities).where(eq(opportunityActivities.opportunityId, fx.orgA.opportunityId));
    expect(acts).toEqual([]);
  });

  it("two submissions of one link land once", async () => {
    const raw = await reviewRow(fx.orgA.organizationId, fx.orgA.opportunityId);
    const results = await Promise.all([
      submitOpportunityReviewAction({ token: raw, recommendation: "no_bid" }),
      submitOpportunityReviewAction({ token: raw, recommendation: "no_bid" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await auditCount(fx.orgA.organizationId, ["opportunity.review.submit"])).toBe(1);
  });
});

describe("C-10: the super admin's role change keeps a partner user a partner", () => {
  it("refuses to make a partner user a team member", async () => {
    const partner = await addMember(fx.orgA.organizationId, "partner");
    signInAs(fx.orgB.userId, fx.orgB.organizationId, { superadmin: true });
    const res = await superadminChangeMemberRoleAction(fx.orgA.organizationId, partner, "admin");
    expect(res.ok).toBe(false);
    const [m] = await db.select({ role: memberships.role }).from(memberships).where(and(eq(memberships.userId, partner), eq(memberships.organizationId, fx.orgA.organizationId)));
    expect(m?.role).toBe("partner");
  });
});

describe("C-16: adding and removing a proposal section are audited", () => {
  it("records proposal.section.add and proposal.section.remove", async () => {
    const added = await addCustomSectionAction({ proposalId: fx.orgA.proposalId, kind: "technical", title: "Extra" });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(await removeSectionAction(fx.orgA.proposalId, added.id)).toEqual({ ok: true });
    expect(await auditCount(fx.orgA.organizationId, ["proposal.section.add"])).toBe(1);
    expect(await auditCount(fx.orgA.organizationId, ["proposal.section.remove"])).toBe(1);
    const left = await db.select({ id: proposalSections.id }).from(proposalSections).where(eq(proposalSections.id, added.id));
    expect(left).toEqual([]);
  });
});

describe("C-17: member actions audit only what matched", () => {
  const memberActions = ["user.role_change", "user.disable", "user.enable", "user.remove", "user.invite_revoke"];

  it("the tenant admin's actions on another organization's member write nothing", async () => {
    const outsider = await addMember(fx.orgB.organizationId, "viewer");
    expect((await changeMemberRoleAction(outsider, "viewer")).ok).toBe(false);
    expect((await setMemberStatusAction(outsider, "disabled")).ok).toBe(false);
    expect((await removeMemberAction(outsider)).ok).toBe(false);
    expect((await revokeInviteAction("00000000-0000-0000-0000-000000000000")).ok).toBe(false);
    expect(await auditCount(fx.orgA.organizationId, memberActions)).toBe(0);
    const [m] = await db.select({ status: memberships.status }).from(memberships).where(eq(memberships.userId, outsider));
    expect(m?.status).toBe("active");
  });

  it("the super admin's actions on a person who is not a member write nothing", async () => {
    const outsider = await addMember(fx.orgB.organizationId, "viewer");
    signInAs(fx.orgB.userId, fx.orgB.organizationId, { superadmin: true });
    const org = fx.orgA.organizationId;
    expect((await superadminChangeMemberRoleAction(org, outsider, "viewer")).ok).toBe(false);
    expect((await superadminSetMembershipStatusAction(org, outsider, "disabled")).ok).toBe(false);
    expect((await superadminRemoveMemberAction(org, outsider)).ok).toBe(false);
    expect((await superadminRevokeInviteAction(org, "00000000-0000-0000-0000-000000000000")).ok).toBe(false);
    expect(await auditCount(org, memberActions)).toBe(0);
  });

  it("a real change is still audited", async () => {
    const member = await addMember(fx.orgA.organizationId, "viewer");
    expect(await changeMemberRoleAction(member, "author")).toEqual({ ok: true });
    expect(await auditCount(fx.orgA.organizationId, ["user.role_change"])).toBe(1);
  });
});
