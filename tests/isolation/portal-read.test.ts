/**
 * BL-SCOUT-PORTAL-LOGIN part 2a — a portal's sign-in as a background job
 * (design §5, §6, §8, §9; §10 tests 3 and 4 for the sign-in).
 *
 * Browserless is mocked (it can't be reached from a test); everything
 * else is real: the portal row, secret-box, the job, the audit.
 * Asserts: Test sign-in queues a job and returns before the browser runs;
 * the job decrypts the company's own password and nothing else; a refused
 * sign-in stops the portal and is never tried again (one run); a "not a
 * robot" check marks it Manual; a code or a missing form needs an admin;
 * a timeout keeps the portal's state; the kept cookies are encrypted and
 * bound to the company and the portal; company B can neither start a
 * sign-in on A's portal nor run a job on it; at most 4 sign-ins a day a
 * portal; and the password and username appear in no audit entry, job
 * row, notification or portal words, even when the portal echoes them.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, notifications, organizationPortals } from "@/db/schema";
import { decryptSecret } from "@/lib/secret-box";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false, organizationId: "", role: "admin" as string } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => session.user,
  getSessionUser: async () => session.user,
}));
vi.mock("@/lib/portal-robots", () => ({
  checkPortalRobots: async () => ({ finding: "allowed", detail: "This site's public pages allow automated reading (robots.txt)." }),
}));

const browser = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock("@/lib/portal-browser", async (orig) => ({
  ...(await orig<typeof import("@/lib/portal-browser")>()),
  portalBrowserConfigured: () => true,
  runPortalSignIn: (...a: unknown[]) => browser.signIn(...a),
}));

// Loaded after the mocks: imported first by the job runner, it would get the real browser.
import "@/lib/portal-read";
import { createPortalAction, setPortalPausedAction, startPortalSignInAction } from "@/app/(app)/settings/portals/actions";
import { PortalBrowserTimeout } from "@/lib/portal-browser";
import { handlePortalRead } from "@/lib/portal-read";

const PASSWORD = `pw-${randomBytes(8).toString("hex")}`;
const USERNAME = `bids-${randomBytes(4).toString("hex")}@example.test`;
const COOKIES = [{ name: "sess", value: "abc123", domain: "bids.example.gov", path: "/", httpOnly: true, secure: true, sameSite: "Lax" }];

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-SCOUT-PORTAL-LOGIN part 2a — Test sign-in", () => {
  let fx: TwoTenantFixture;
  const cleanups: (() => Promise<void>)[] = [];

  beforeEach(async () => {
    vi.stubEnv("FORGE_SECRET_KEYS", `k1:${randomBytes(32).toString("base64")}`);
    fx = await createTwoTenants("portal-read");
    for (const org of [fx.orgA, fx.orgB]) {
      const tier = await createTierAndSubscribe({ organizationId: org.organizationId, slug: `pread-${org.organizationId.slice(0, 8)}`, name: "Portals test", quotas: { portalsIncluded: 3 } });
      cleanups.push(tier.cleanup);
    }
    as(fx.orgA);
    browser.signIn.mockReset();
    background.length = 0;
  });

  afterEach(async () => {
    while (cleanups.length > 0) await cleanups.pop()!();
    await fx.cleanup();
    vi.unstubAllEnvs();
  });

  function as(org: { userId: string; organizationId: string }) {
    session.user.id = org.userId;
    session.user.organizationId = org.organizationId;
  }

  async function addPortal(url = "https://bids.example.gov/login"): Promise<string> {
    const res = await createPortalAction({ signInUrl: url, kind: "state", name: "State bids", username: USERNAME, password: PASSWORD, confirmed: true });
    if (!res.ok) throw new Error(res.error);
    return res.portalId!;
  }
  const row = async (id: string) => (await db.select().from(organizationPortals).where(eq(organizationPortals.id, id)))[0]!;
  const jobsOf = (organizationId: string) => db.select().from(backgroundJobs).where(and(eq(backgroundJobs.organizationId, organizationId), eq(backgroundJobs.kind, "portal_read")));
  const used = async (organizationId: string) =>
    (await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, "portal.credential_used")))).map((e) => e.metadata as Record<string, unknown>);

  it("queues the sign-in, signs in with the company's own password in the job, and keeps the cookies encrypted", async () => {
    const id = await addPortal();
    browser.signIn.mockResolvedValue({ outcome: "signed_in", message: "", cookies: COOKIES });

    const res = await startPortalSignInAction({ portalId: id });
    if (!res.ok) throw new Error(res.error);
    expect(res.job.open).toBe(true);
    expect(browser.signIn).not.toHaveBeenCalled();

    await drain();
    expect(browser.signIn).toHaveBeenCalledTimes(1);
    expect(browser.signIn.mock.calls[0][0]).toEqual({ signInUrl: "https://bids.example.gov/login", username: USERNAME, password: PASSWORD, cookies: [], mode: "test" });

    const after = await row(id);
    expect(after).toMatchObject({ status: "ready", lastSignInOutcome: "signed_in" });
    expect(after.cookiesCiphertext).toMatch(/^fsb1\./);
    const ctx = { purpose: "portal_credential" as const, organizationId: fx.orgA.organizationId, subject: id };
    expect(JSON.parse(decryptSecret(after.cookiesCiphertext!, ctx))).toEqual(COOKIES);
    expect(() => decryptSecret(after.cookiesCiphertext!, { ...ctx, organizationId: fx.orgB.organizationId })).toThrow(/auth_failed/);

    const [job] = await jobsOf(fx.orgA.organizationId);
    expect(job).toMatchObject({ status: "done", maxAttempts: 1, resourceId: id });
    expect(await used(fx.orgA.organizationId)).toEqual([expect.objectContaining({ jobId: job.id, mode: "test", by: "person", outcome: "signed_in", cookiesKept: 1 })]);

    // The next sign-in brings the kept cookies.
    browser.signIn.mockResolvedValue({ outcome: "signed_in", message: "", cookies: [], usedCookies: true });
    const again = await startPortalSignInAction({ portalId: id });
    expect(again.ok).toBe(true);
    await drain();
    expect(browser.signIn.mock.calls[1][0].cookies).toEqual(COOKIES);
    // Signed in on the kept cookies with none new: the kept ones stay.
    expect((await row(id)).cookiesCiphertext).toBe(after.cookiesCiphertext);
  });

  it("stops the portal after one refused sign-in, never tries again, and keeps no trace of the password", async () => {
    const id = await addPortal();
    browser.signIn.mockResolvedValue({ outcome: "failed", message: `Invalid password ${PASSWORD} for ${USERNAME}.`, cookies: COOKIES });

    const res = await startPortalSignInAction({ portalId: id });
    expect(res.ok).toBe(true);
    await drain();
    expect(browser.signIn).toHaveBeenCalledTimes(1);

    const after = await row(id);
    expect(after.status).toBe("needs_attention");
    expect(after.statusDetail).toContain("The sign-in was refused.");
    expect(after.statusDetail).toContain("Invalid password •••• for ••••.");
    expect(after.cookiesCiphertext).toBeNull();
    const [job] = await jobsOf(fx.orgA.organizationId);
    expect(job).toMatchObject({ status: "failed", attempts: 1, maxAttempts: 1 });
    expect(await used(fx.orgA.organizationId)).toEqual([expect.objectContaining({ outcome: "failed" })]);

    // Test 4: nothing the read wrote carries the username or the password.
    const audits = await db.select().from(auditLogs).where(eq(auditLogs.organizationId, fx.orgA.organizationId));
    const notes = await db.select().from(notifications).where(eq(notifications.organizationId, fx.orgA.organizationId));
    const plain = JSON.stringify({ audits, notes, job, row: { ...after, usernameCiphertext: null, passwordCiphertext: null } });
    expect(plain).not.toContain(PASSWORD);
    expect(plain).not.toContain(USERNAME);

    // The nightly read (no person) would not sign in to it; a person may decide to try again.
    await expect(handlePortalRead({ ...job, requestedByUserId: null })).rejects.toThrow(/needs an admin/);
    expect(browser.signIn).toHaveBeenCalledTimes(1);
  });

  it("marks a portal with a “not a robot” check Manual, needs an admin for a code, and keeps the state on a timeout", async () => {
    const captcha = await addPortal("https://one.example.gov/login");
    const code = await addPortal("https://two.example.gov/login");
    const slow = await addPortal("https://three.example.gov/login");
    browser.signIn.mockImplementation(async (input: { signInUrl: string }) => {
      if (input.signInUrl.includes("one.")) return { outcome: "captcha", message: "" };
      if (input.signInUrl.includes("two.")) return { outcome: "code_asked", message: "" };
      throw new PortalBrowserTimeout();
    });
    for (const id of [captcha, code, slow]) expect((await startPortalSignInAction({ portalId: id })).ok).toBe(true);
    await drain();
    expect(browser.signIn).toHaveBeenCalledTimes(3);
    expect(await row(captcha)).toMatchObject({ status: "manual", lastSignInOutcome: "captcha" });
    expect(await row(code)).toMatchObject({ status: "needs_attention", lastSignInOutcome: "code_asked" });
    const timedOut = await row(slow);
    expect(timedOut).toMatchObject({ status: "ready", lastSignInOutcome: "timeout" });
    expect(timedOut.statusDetail).toContain("3 minutes");
  });

  it("refuses company B's sign-in on A's portal, and a job of B's on A's portal touches nothing", async () => {
    const id = await addPortal();
    browser.signIn.mockResolvedValue({ outcome: "signed_in", message: "", cookies: COOKIES });
    as(fx.orgB);
    const res = await startPortalSignInAction({ portalId: id });
    expect(res).toEqual({ ok: false, error: "That portal was not found." });
    expect(await jobsOf(fx.orgB.organizationId)).toHaveLength(0);

    // A job row claiming B's organization and A's portal: the handler finds no portal.
    const forged = { id: "00000000-0000-4000-8000-000000000009", organizationId: fx.orgB.organizationId, kind: "portal_read", resourceId: id, payload: { mode: "test" }, requestedByUserId: fx.orgB.userId } as never;
    await expect(handlePortalRead(forged)).rejects.toThrow(/removed/);
    expect(browser.signIn).not.toHaveBeenCalled();
    expect(await row(id)).toMatchObject({ lastSignInAt: null, cookiesCiphertext: null });
    expect(await used(fx.orgA.organizationId)).toEqual([]);
  });

  it("refuses a paused portal and a fifth sign-in in a day, at the click", async () => {
    const paused = await addPortal("https://paused.example.gov/login");
    expect((await setPortalPausedAction({ portalId: paused, paused: true })).ok).toBe(true);
    expect(await startPortalSignInAction({ portalId: paused })).toEqual({ ok: false, error: "This portal is paused. Resume it first." });

    const id = await addPortal();
    browser.signIn.mockResolvedValue({ outcome: "signed_in", message: "", cookies: [] });
    for (let i = 0; i < 4; i++) {
      expect((await startPortalSignInAction({ portalId: id })).ok).toBe(true);
      await drain();
    }
    const fifth = await startPortalSignInAction({ portalId: id });
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) expect(fifth.error).toContain("4 times today");
    expect(browser.signIn).toHaveBeenCalledTimes(4);
  });
});
