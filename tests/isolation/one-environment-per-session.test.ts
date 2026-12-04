/**
 * BL-ACCESS-REQUEST phase 1 — one environment per session
 * (docs/design/BL-ACCESS-REQUEST.md §6).
 *
 * - the token refresh never picks an environment for a person with more
 *   than one; it sends them to the picker, and ends a session whose
 *   environment they may no longer enter (the sign-in defect);
 * - requireOrgMember / requireOrgAdmin accept only the session's own
 *   environment, and record the refusal as `other_environment`;
 * - the edge gate lets a person with no environment chosen reach only the
 *   picker, sign-out and the account's security page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { db } from "@/db";
import { auditLogs, memberships, organizations, users } from "@/db/schema";
import { requireOrgAdmin, requireOrgMember } from "@/lib/auth-helpers";
import { environmentsOf, resolveSessionEnvironment, roleIn } from "@/lib/session-environment";
import { environmentGateRedirect } from "@/lib/session-policy";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;
const PERSON = `oneenv-${Date.now().toString(36)}`;

function signedIn(organizationId: string | null, role: "admin" | "viewer" = "viewer") {
  authMock.mockResolvedValue({
    user: { id: PERSON, email: `${PERSON}@example.test`, isSuperadmin: false, organizationId, role, mfa: "ok", pid: null },
  });
}

beforeEach(async () => {
  fx = await createTwoTenants("oneenv");
  await db.insert(users).values({ id: PERSON, email: `${PERSON}@example.test`, emailVerified: new Date() });
  // Member of both: admin in A, viewer in B.
  await db.insert(memberships).values([
    { userId: PERSON, organizationId: fx.orgA.organizationId, role: "admin", status: "active" },
    { userId: PERSON, organizationId: fx.orgB.organizationId, role: "viewer", status: "active" },
  ]);
});

afterEach(async () => {
  await db.delete(users).where(eq(users.id, PERSON));
  await fx.cleanup();
  authMock.mockReset();
});

describe("the token refresh", () => {
  it("does not choose for a person with two environments: the picker comes first", async () => {
    const r = await resolveSessionEnvironment(PERSON, null);
    expect(r).toMatchObject({ organizationId: null, role: null, choose: true, ended: false });
    expect((await environmentsOf(PERSON)).map((e) => e.organizationId).sort()).toEqual(
      [fx.orgA.organizationId, fx.orgB.organizationId].sort(),
    );
  });

  it("lets a person with one environment straight in", async () => {
    const r = await resolveSessionEnvironment(fx.orgA.userId, null);
    expect(r).toMatchObject({ organizationId: fx.orgA.organizationId, role: "admin", choose: false, ended: false });
  });

  it("keeps the environment in the token and refreshes the role from that membership only", async () => {
    const r = await resolveSessionEnvironment(PERSON, fx.orgB.organizationId);
    expect(r).toMatchObject({ organizationId: fx.orgB.organizationId, role: "viewer", ended: false });
  });

  it("ends the session when the person is removed from, or disabled in, the token's environment", async () => {
    await db
      .update(memberships)
      .set({ status: "disabled" })
      .where(and(eq(memberships.userId, PERSON), eq(memberships.organizationId, fx.orgB.organizationId)));
    expect((await resolveSessionEnvironment(PERSON, fx.orgB.organizationId)).ended).toBe(true);
    // The other environment is untouched, and is the only one left.
    expect((await resolveSessionEnvironment(PERSON, null)).organizationId).toBe(fx.orgA.organizationId);
  });

  it("ends the session when the token's environment is disabled", async () => {
    await db.update(organizations).set({ disabledAt: new Date() }).where(eq(organizations.id, fx.orgA.organizationId));
    expect((await resolveSessionEnvironment(PERSON, fx.orgA.organizationId)).ended).toBe(true);
    expect(await roleIn(PERSON, fx.orgA.organizationId)).toBeNull();
  });

  it("never grants an environment the person is not a member of", async () => {
    expect(await roleIn(fx.orgA.userId, fx.orgB.organizationId)).toBeNull();
    expect((await resolveSessionEnvironment(fx.orgA.userId, fx.orgB.organizationId)).ended).toBe(true);
  });
});

describe("requireOrgMember / requireOrgAdmin", () => {
  it("accept the session's own environment", async () => {
    signedIn(fx.orgA.organizationId, "admin");
    await expect(requireOrgMember(fx.orgA.organizationId)).resolves.toMatchObject({ id: PERSON });
    await expect(requireOrgAdmin(fx.orgA.organizationId)).resolves.toMatchObject({ id: PERSON });
  });

  it("refuse another environment the person also belongs to, and record it there as other_environment", async () => {
    signedIn(fx.orgB.organizationId, "viewer");
    await expect(requireOrgMember(fx.orgA.organizationId)).rejects.toThrow("REDIRECT:/");
    // Admin in A, but the session is in B: still refused.
    await expect(requireOrgAdmin(fx.orgA.organizationId)).rejects.toThrow("REDIRECT:/");
    const rows = await db
      .select({ orgId: auditLogs.organizationId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.actorUserId, PERSON), eq(auditLogs.action, "auth_denied")));
    expect(rows.length).toBe(2);
    for (const r of rows) {
      expect(r.orgId).toBe(fx.orgB.organizationId);
      expect((r.metadata as { reason: string }).reason).toBe("other_environment");
    }
  });

  it("refuse an admin action to a viewer of the session's environment", async () => {
    signedIn(fx.orgB.organizationId, "viewer");
    await expect(requireOrgAdmin(fx.orgB.organizationId)).rejects.toThrow("REDIRECT:/");
  });

  afterEach(async () => {
    await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, [PERSON]));
  });
});

describe("the edge gate", () => {
  it("sends a person with no environment chosen to the picker, except sign-out and their security page", () => {
    expect(environmentGateRedirect("/", "ok", true)).toBe("/choose-environment");
    expect(environmentGateRedirect("/opportunities/x", "ok", true)).toBe("/choose-environment");
    expect(environmentGateRedirect("/api/opportunities/x/attachments", "ok", true)).toBe("/choose-environment");
    expect(environmentGateRedirect("/choose-environment", "ok", true)).toBeNull();
    expect(environmentGateRedirect("/api/auth/signout", "ok", true)).toBeNull();
    expect(environmentGateRedirect("/settings/security", "ok", true)).toBeNull();
  });

  it("leaves alone a session with an environment, and one still at the second step", () => {
    expect(environmentGateRedirect("/", "ok", false)).toBeNull();
    expect(environmentGateRedirect("/", "pending", true)).toBeNull();
  });
});
