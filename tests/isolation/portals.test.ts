/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals, design §10 tests 1,
 * 2 and 5, plus the allowance and the audit.
 *
 * 1. Company B cannot edit, change the password of, pause, check or
 *    remove company A's portal, by its id, and does not see it listed.
 * 2. A's stored username and password do not decrypt under B's id or
 *    under another portal's id (secret-box binds both).
 * 5. A member who is not an admin sees no username hint, and the
 *    actions refuse them (requireOrgAdmin).
 * Also: the password never appears in a returned value, the row's plain
 * columns or an audit entry; the confirmation is audited word for word;
 * a site that forbids automated reading is saved as Refused; the plan's
 * allowance is enforced; Remove deletes the
 * secrets at once and keeps the row.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, fileUploads, organizationPortals, tenantAddons, tenantSubscriptions, tierAddons } from "@/db/schema";
import { getStorageProvider } from "@/lib/storage";
import { completeUpload, createUploadIntent } from "@/lib/uploads";
import { decryptSecret } from "@/lib/secret-box";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false, organizationId: "", role: "admin" as string }, admin: true }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => {
    if (!session.admin) throw new Error("NEXT_REDIRECT: not an admin");
    return session.user;
  },
  getSessionUser: async () => session.user,
}));

const robots = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock("@/lib/portal-robots", () => ({ checkPortalRobots: (...a: unknown[]) => robots.check(...a) }));

import {
  createPortalAction,
  filePortalPermissionAction,
  recheckPortalRobotsAction,
  removePortalAction,
  setPortalCredentialAction,
  setPortalPausedAction,
  updatePortalAction,
} from "@/app/(app)/settings/portals/actions";
import { listPortals, portalAllowance } from "@/lib/portals";

const PASSWORD = `pw-${randomBytes(8).toString("hex")}`;
const USERNAME = "acme-bids@example.test";

describe("BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals", () => {
  let fx: TwoTenantFixture;
  const cleanups: (() => Promise<void>)[] = [];

  beforeEach(async () => {
    vi.stubEnv("FORGE_SECRET_KEYS", `k1:${randomBytes(32).toString("base64")}`);
    fx = await createTwoTenants("portals");
    for (const org of [fx.orgA, fx.orgB]) {
      const tier = await createTierAndSubscribe({ organizationId: org.organizationId, slug: `portals-${org.organizationId.slice(0, 8)}`, name: "Portals test", quotas: { portalsIncluded: 2 } });
      cleanups.push(tier.cleanup);
    }
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    session.user.role = "admin";
    session.admin = true;
    robots.check.mockReset().mockResolvedValue({ finding: "allowed", detail: "This site's public pages allow automated reading (robots.txt)." });
  });

  afterEach(async () => {
    while (cleanups.length > 0) await cleanups.pop()!();
    await fx.cleanup();
    vi.unstubAllEnvs();
  });

  const add = (over: Record<string, unknown> = {}) =>
    createPortalAction({ signInUrl: "https://bids.example.gov/login", kind: "state", name: "", username: USERNAME, password: PASSWORD, confirmed: true, ...over });
  const row = async (id: string) => (await db.select().from(organizationPortals).where(eq(organizationPortals.id, id)))[0]!;
  const audits = (organizationId: string) => db.select().from(auditLogs).where(eq(auditLogs.organizationId, organizationId));

  it("saves a portal with its secrets encrypted and bound to the company and the portal, and audits the confirmation", async () => {
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    const saved = await row(res.portalId!);
    expect(saved).toMatchObject({ organizationId: fx.orgA.organizationId, name: "bids.example.gov", kind: "state", status: "ready", robotsFinding: "allowed", usernameHint: "ac••••" });
    expect(saved.passwordCiphertext).toMatch(/^fsb1\./);

    const ctx = { purpose: "portal_credential" as const, organizationId: fx.orgA.organizationId, subject: saved.id };
    expect(decryptSecret(saved.passwordCiphertext!, ctx)).toBe(PASSWORD);
    expect(decryptSecret(saved.usernameCiphertext!, ctx)).toBe(USERNAME);
    // Test 2: not under B's id, not under another portal's id, not without the portal.
    expect(() => decryptSecret(saved.passwordCiphertext!, { ...ctx, organizationId: fx.orgB.organizationId })).toThrow(/auth_failed/);
    expect(() => decryptSecret(saved.passwordCiphertext!, { ...ctx, subject: "00000000-0000-4000-8000-000000000001" })).toThrow(/auth_failed/);
    expect(() => decryptSecret(saved.passwordCiphertext!, { purpose: "portal_credential", organizationId: fx.orgA.organizationId })).toThrow(/auth_failed/);

    const entries = await audits(fx.orgA.organizationId);
    const actions = entries.map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(["portal.create", "portal.terms_confirmed", "portal.credential_set"]));
    const confirmed = entries.find((e) => e.action === "portal.terms_confirmed")!;
    expect(confirmed.metadata).toMatchObject({ step: "add portal", sentence: saved.termsSentence, robots: "allowed" });
    expect(saved.termsSentence).toContain("may use automated access to this portal under its terms of use");
    // The password is in no returned message, plain column or audit entry.
    const plain = JSON.stringify({ res, entries, saved: { ...saved, passwordCiphertext: null, usernameCiphertext: null } });
    expect(plain).not.toContain(PASSWORD);
    expect(JSON.stringify(entries)).not.toContain(USERNAME);
  });

  it("refuses a portal without the confirmation, and saves a site that forbids automated reading as Refused", async () => {
    expect(await add({ confirmed: false })).toMatchObject({ ok: false });
    expect(await add({ signInUrl: "http://bids.example.gov" })).toMatchObject({ ok: false });
    robots.check.mockResolvedValueOnce({ finding: "forbidden", detail: "This site forbids automated reading (robots.txt, User-agent: *: Disallow: /)." });
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    expect(res.message).toMatch(/Refused/);
    expect((await row(res.portalId!)).status).toBe("refused");
    // Resuming a paused refused portal does not make it ready.
    await setPortalPausedAction({ portalId: res.portalId!, paused: true });
    await setPortalPausedAction({ portalId: res.portalId!, paused: false });
    expect((await row(res.portalId!)).status).toBe("refused");
  });

  it("keeps to the plan's allowance, which a customer override raises", async () => {
    expect(await add({ signInUrl: "https://one.example.gov" })).toMatchObject({ ok: true });
    expect(await add({ signInUrl: "https://one.example.gov" })).toMatchObject({ ok: false, error: "This portal is already on your list." });
    expect(await add({ signInUrl: "https://two.example.gov" })).toMatchObject({ ok: true });
    const third = await add({ signInUrl: "https://three.example.gov" });
    expect(third).toMatchObject({ ok: false });
    expect(third.ok ? "" : third.error).toMatch(/all are in use/);

    // A super admin's allowance for this customer (an override) raises it.
    await db
      .update(tenantSubscriptions)
      .set({ customOverrides: { quotas: { portalsIncluded: 3 } } })
      .where(eq(tenantSubscriptions.organizationId, fx.orgA.organizationId));
    expect(await portalAllowance(fx.orgA.organizationId)).toMatchObject({ used: 2, limit: 3, open: true });
    expect(await add({ signInUrl: "https://three.example.gov" })).toMatchObject({ ok: true });
  });

  it("raises the allowance with an Extra portals add-on", async () => {
    expect(await add({ signInUrl: "https://one.example.gov" })).toMatchObject({ ok: true });
    expect(await add({ signInUrl: "https://two.example.gov" })).toMatchObject({ ok: true });
    expect(await add({ signInUrl: "https://three.example.gov" })).toMatchObject({ ok: false });
    const [addon] = await db
      .insert(tierAddons)
      .values({ slug: `portals-${randomBytes(4).toString("hex")}`, name: "Extra portals", kind: "portals", amountPerUnit: 3 })
      .returning();
    cleanups.push(async () => {
      await db.delete(tenantAddons).where(eq(tenantAddons.addonId, addon!.id));
      await db.delete(tierAddons).where(eq(tierAddons.id, addon!.id));
    });
    await db.insert(tenantAddons).values({ organizationId: fx.orgA.organizationId, addonId: addon!.id, quantity: 1 });
    expect(await portalAllowance(fx.orgA.organizationId)).toMatchObject({ used: 2, limit: 5, open: true });
    expect(await add({ signInUrl: "https://three.example.gov" })).toMatchObject({ ok: true });
  });

  it("files written permission from an upload: a Refused portal becomes Ready, and B cannot file onto A's portal", async () => {
    robots.check.mockResolvedValue({ finding: "forbidden", detail: "This site forbids automated reading (robots.txt, User-agent: *: Disallow: /)." });
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    const stored = async (userId: string, organizationId: string) => {
      const bytes = new TextEncoder().encode("Permission to read our portal automatically. Signed, the portal's owner.");
      const intent = await createUploadIntent({ organizationId, actor: { userId, email: null }, purpose: "document", fileName: "permission.txt", size: bytes.byteLength, origin: "" });
      if (!intent.ok) throw new Error(intent.error);
      const [up] = await db.select().from(fileUploads).where(and(eq(fileUploads.organizationId, organizationId), eq(fileUploads.id, intent.uploadId)));
      await getStorageProvider().put({ key: up!.storageKey, bytes, contentType: up!.contentType });
      const done = await completeUpload({ organizationId, actor: { userId, email: null }, uploadId: intent.uploadId });
      if (!done.ok) throw new Error(done.error);
      return { uploadId: intent.uploadId, key: up!.storageKey };
    };

    // Company B, with its own upload, cannot file it onto A's portal.
    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    const bFile = await stored(fx.orgB.userId, fx.orgB.organizationId);
    expect(await filePortalPermissionAction({ portalId: res.portalId!, uploadId: bFile.uploadId })).toEqual({ ok: false, error: "That portal was not found." });
    expect((await db.select().from(fileUploads).where(eq(fileUploads.id, bFile.uploadId)))[0]!.status).toBe("stored");

    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    const aFile = await stored(fx.orgA.userId, fx.orgA.organizationId);
    expect(await filePortalPermissionAction({ portalId: res.portalId!, uploadId: aFile.uploadId })).toMatchObject({ ok: true, message: expect.stringMatching(/Ready/) });
    const saved = await row(res.portalId!);
    expect(saved).toMatchObject({ status: "ready", permissionFileName: "permission.txt", permissionStorageKey: aFile.key, permissionUploadId: aFile.uploadId });
    expect((await db.select().from(fileUploads).where(eq(fileUploads.id, aFile.uploadId)))[0]!.status).toBe("claimed");
    // Checking the site again, or pausing and resuming, keeps it Ready: the permission is on file.
    await recheckPortalRobotsAction({ portalId: res.portalId! });
    await setPortalPausedAction({ portalId: res.portalId!, paused: true });
    await setPortalPausedAction({ portalId: res.portalId!, paused: false });
    expect((await row(res.portalId!)).status).toBe("ready");
    const entry = (await audits(fx.orgA.organizationId)).find((e) => e.action === "portal.permission_uploaded")!;
    expect(entry.metadata).toMatchObject({ uploadId: aFile.uploadId, fileName: "permission.txt" });
  });

  it("test 1: company B cannot list, edit, change the password of, pause, check or remove A's portal", async () => {
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    const id = res.portalId!;
    const before = await row(id);

    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await listPortals(fx.orgB.organizationId, { admin: true })).toEqual([]);
    const notFound = { ok: false, error: "That portal was not found." };
    expect(await updatePortalAction({ portalId: id, name: "Mine now", kind: "other" })).toEqual(notFound);
    expect(await setPortalCredentialAction({ portalId: id, username: "b", password: "b-password" })).toEqual(notFound);
    expect(await setPortalPausedAction({ portalId: id, paused: true })).toEqual(notFound);
    expect(await recheckPortalRobotsAction({ portalId: id })).toEqual(notFound);
    expect(await removePortalAction({ portalId: id })).toEqual(notFound);
    expect(await removePortalAction({ portalId: "not-a-uuid" })).toEqual(notFound);
    expect(robots.check).toHaveBeenCalledTimes(1);

    const after = await row(id);
    expect(after).toEqual(before);
    expect(await audits(fx.orgB.organizationId)).toEqual([]);
  });

  it("test 5: a member who is not an admin sees no username hint and cannot change anything", async () => {
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    const [member] = await listPortals(fx.orgA.organizationId, { admin: false });
    expect(member).toMatchObject({ id: res.portalId, usernameHint: null, credentialSetAt: null });
    session.admin = false;
    session.user.role = "member";
    await expect(add({ signInUrl: "https://other.example.gov" })).rejects.toThrow(/NEXT_REDIRECT/);
    await expect(removePortalAction({ portalId: res.portalId! })).rejects.toThrow(/NEXT_REDIRECT/);
    await expect(setPortalCredentialAction({ portalId: res.portalId!, username: "x", password: "y" })).rejects.toThrow(/NEXT_REDIRECT/);
    expect((await row(res.portalId!)).removedAt).toBeNull();
  });

  it("changes the password without showing the old one, and Remove deletes the secrets but keeps the row", async () => {
    const res = await add();
    if (!res.ok) throw new Error(res.error);
    const id = res.portalId!;
    const first = await row(id);
    const changed = await setPortalCredentialAction({ portalId: id, username: "new-user", password: "new-password" });
    expect(changed).toMatchObject({ ok: true });
    const second = await row(id);
    expect(second.passwordCiphertext).not.toBe(first.passwordCiphertext);
    expect(second.usernameHint).toBe("ne••••");
    expect(decryptSecret(second.passwordCiphertext!, { purpose: "portal_credential", organizationId: fx.orgA.organizationId, subject: id })).toBe("new-password");

    expect(await updatePortalAction({ portalId: id, name: "Virginia bids", kind: "state" })).toMatchObject({ ok: true });
    expect(await removePortalAction({ portalId: id })).toMatchObject({ ok: true });
    const removed = await row(id);
    expect(removed).toMatchObject({ name: "Virginia bids", usernameCiphertext: null, passwordCiphertext: null, cookiesCiphertext: null, keyId: null, usernameHint: "" });
    expect(removed.removedAt).not.toBeNull();
    expect(await listPortals(fx.orgA.organizationId, { admin: true })).toEqual([]);
    expect(await portalAllowance(fx.orgA.organizationId)).toMatchObject({ used: 0 });
    // Removed: the same address may be added again.
    expect(await add()).toMatchObject({ ok: true });
    const removeEntry = (await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "portal.remove"))))[0]!;
    expect(removeEntry.metadata).toMatchObject({ credentialsDeleted: true });
  });
});
