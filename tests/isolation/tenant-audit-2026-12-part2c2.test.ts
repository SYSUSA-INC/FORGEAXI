/**
 * BL-TENANT-AUDIT part 2c-2 (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2), against Postgres, two tenants:
 *
 * - C-14: a super admin's platform action is recorded in the staff audit
 *   log (migration 0207) even when the staff account has no company, and a
 *   deleted company's record survives it;
 * - C-15: staff reads across companies are recorded: the platform audit
 *   log's list and export, and the list of a company's admins (also in
 *   that company's own log).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "crypto";
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { auditLogs, organizations, staffAuditLogs, users } from "@/db/schema";
import { deleteOrganizationAction, setUserDisabledAction } from "@/app/(app)/admin/actions";
import { listOrgAdminsAction } from "@/app/(app)/admin/orgs/[id]/actions";
import { exportPlatformAuditLogCsvAction, listPlatformAuditEventsAction } from "@/app/(app)/platform/audit-log/actions";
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

let fx: TwoTenantFixture;
let staffId: string;
const extraUsers: string[] = [];

async function newUser(): Promise<string> {
  const id = `audit2c2-${randomBytes(6).toString("hex")}`;
  await db.insert(users).values({ id, name: id, email: `${id}@x.test`, emailVerified: new Date() });
  extraUsers.push(id);
  return id;
}

function staffRows(action: string) {
  return db
    .select({ target: staffAuditLogs.targetOrganizationId, metadata: staffAuditLogs.metadata })
    .from(staffAuditLogs)
    .where(and(eq(staffAuditLogs.actorUserId, staffId), eq(staffAuditLogs.action, action)));
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2c2");
  // A super admin with no company of their own: before C-14 such an account left no record.
  staffId = await newUser();
  await db.update(users).set({ isSuperadmin: true }).where(eq(users.id, staffId));
  authMock.mockResolvedValue({ user: { id: staffId, email: `${staffId}@x.test`, isSuperadmin: true, organizationId: null, role: null, mfa: "ok", pid: null } });
});

afterEach(async () => {
  await db.delete(staffAuditLogs).where(eq(staffAuditLogs.actorUserId, staffId));
  await fx.cleanup();
  if (extraUsers.length) await db.delete(users).where(inArray(users.id, extraUsers.splice(0)));
  authMock.mockReset();
});

describe("C-14: staff actions are recorded when the staff account has no company", () => {
  it("disabling an account with no company writes a staff audit row", async () => {
    const loner = await newUser();
    expect(await setUserDisabledAction(loner, true)).toEqual({ ok: true });
    expect(await staffRows("user.set_disabled")).toHaveLength(1);
  });

  it("deleting a company keeps the record, naming the company", async () => {
    expect(await deleteOrganizationAction(fx.orgB.organizationId)).toEqual({ ok: true });
    const gone = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, fx.orgB.organizationId));
    expect(gone).toEqual([]);
    const rows = await staffRows("org.delete");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.target).toBe(fx.orgB.organizationId);
  });
});

describe("C-15: staff reads across companies are recorded", () => {
  it("the platform audit log's list and export", async () => {
    await listPlatformAuditEventsAction({});
    const res = await exportPlatformAuditLogCsvAction({});
    expect(res.ok).toBe(true);
    expect(await staffRows("platform.audit_log.list")).toHaveLength(1);
    const exp = await staffRows("platform.audit_log.export");
    expect(exp).toHaveLength(1);
    expect(exp[0]?.metadata).toMatchObject({ category: "read", superadmin: true });
  });

  it("listing a company's admins is recorded in the staff log and in that company's log", async () => {
    const admins = await listOrgAdminsAction(fx.orgA.organizationId);
    expect(admins.map((a) => a.userId)).toContain(fx.orgA.userId);
    expect((await staffRows("tenant.view_admins"))[0]?.target).toBe(fx.orgA.organizationId);
    const tenantRows = await db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "tenant.view_admins")));
    expect(tenantRows).toHaveLength(1);
  });
});
