/**
 * BL-SCOUT-PORTAL-LOGIN part 3b — one-time codes (design §7, decision 7
 * "Any company admin").
 *
 * Browserless and the AI are mocked (they can't be reached from a test);
 * everything else is real: the portal row, secret-box, the jobs, the
 * inbox, the audit. Asserts: a portal that asks for a code waits 10
 * minutes with its browser kept (its address encrypted, bound to the
 * company and the portal) and every active admin of that company, and no
 * one else, gets an inbox item; an admin's code is typed into that browser
 * once; a mistyped code keeps the page waiting; the right code keeps the
 * cookies and, on a read, a background job reads the list in the same
 * browser (no password typed again) and stops it; company B can't type a
 * code into A's portal; a second admin can't take a page being typed
 * into; after 10 minutes the code is refused and the jobs cron stops the
 * browser; and the code appears in no row, job, notification or audit.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, memberships, notifications, organizationPortals, users } from "@/db/schema";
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

const browser = vi.hoisted(() => ({ signIn: vi.fn(), code: vi.fn(), gather: vi.fn(), close: vi.fn() }));
vi.mock("@/lib/portal-browser", async (orig) => ({
  ...(await orig<typeof import("@/lib/portal-browser")>()),
  portalBrowserConfigured: () => true,
  runPortalSignIn: (...a: unknown[]) => browser.signIn(...a),
  runPortalCode: (...a: unknown[]) => browser.code(...a),
  runPortalGather: (...a: unknown[]) => browser.gather(...a),
  closePortalBrowser: (...a: unknown[]) => browser.close(...a),
}));
const ai = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/portal-list-read", () => ({
  readPortalList: (...a: unknown[]) => ai.read(...a),
}));

// Loaded after the mocks: imported first by the job runner, it would get the real browser.
import "@/lib/portal-read";
import { createPortalAction, enterPortalCodeAction, startPortalSignInAction } from "@/app/(app)/settings/portals/actions";
import { sweepPortalCodeWaits } from "@/lib/portal-code";

const PASSWORD = `pw-${randomBytes(8).toString("hex")}`;
const USERNAME = `bids-${randomBytes(4).toString("hex")}@example.test`;
const CODE = `${100000 + (randomBytes(3).readUIntBE(0, 3) % 800000)}`;
const KEPT = { connect: "wss://production-sfo.browserless.io/e/x/session/connect/s1?token=k", stop: "https://production-sfo.browserless.io/session/s1?token=k" };
const COOKIES = [{ name: "sess", value: "abc123", domain: "bids.example.gov", path: "/" }];

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-SCOUT-PORTAL-LOGIN part 3b — one-time codes", () => {
  let fx: TwoTenantFixture;
  const cleanups: (() => Promise<void>)[] = [];
  const extraUsers: string[] = [];

  beforeEach(async () => {
    vi.stubEnv("FORGE_SECRET_KEYS", `k1:${randomBytes(32).toString("base64")}`);
    fx = await createTwoTenants("portal-code");
    for (const org of [fx.orgA, fx.orgB]) {
      const tier = await createTierAndSubscribe({ organizationId: org.organizationId, slug: `pcode-${org.organizationId.slice(0, 8)}`, name: "Portals test", quotas: { portalsIncluded: 3 } });
      cleanups.push(tier.cleanup);
    }
    as(fx.orgA);
    for (const k of Object.values(browser)) k.mockReset();
    ai.read.mockReset();
    ai.read.mockResolvedValue({ created: 2, message: "2 new in Scout." });
    background.length = 0;
  });

  afterEach(async () => {
    while (cleanups.length > 0) await cleanups.pop()!();
    await fx.cleanup();
    if (extraUsers.length) await db.delete(users).where(inArray(users.id, extraUsers.splice(0)));
    vi.unstubAllEnvs();
  });

  function as(org: { userId: string; organizationId: string }) {
    session.user.id = org.userId;
    session.user.organizationId = org.organizationId;
  }

  async function member(organizationId: string, role: "admin" | "capture", status: "active" | "disabled" = "active"): Promise<string> {
    const [u] = await db.insert(users).values({ email: `m-${randomBytes(5).toString("hex")}@example.test`, name: "Member" }).returning({ id: users.id });
    extraUsers.push(u.id);
    await db.insert(memberships).values({ organizationId, userId: u.id, role, status });
    return u.id;
  }

  async function addPortal(url = "https://bids.example.gov/login"): Promise<string> {
    const res = await createPortalAction({ signInUrl: url, kind: "state", name: "State bids", username: USERNAME, password: PASSWORD, confirmed: true });
    if (!res.ok) throw new Error(res.error);
    return res.portalId!;
  }

  async function askedForCode(read: boolean, url?: string): Promise<string> {
    const id = await addPortal(url);
    browser.signIn.mockResolvedValue({ outcome: "code_asked", message: "", codeBox: true, keptBrowser: KEPT });
    const res = await startPortalSignInAction({ portalId: id, read });
    if (!res.ok) throw new Error(res.error);
    await drain();
    return id;
  }

  const row = async (id: string) => (await db.select().from(organizationPortals).where(eq(organizationPortals.id, id)))[0]!;
  const audits = async (organizationId: string, action: string) =>
    (await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, action)))).map((e) => ({ actor: e.actorUserId, ...(e.metadata as Record<string, unknown>) }));

  async function codeLeftNowhere(organizationId: string) {
    const rows = [
      ...(await db.select().from(organizationPortals).where(eq(organizationPortals.organizationId, organizationId))),
      ...(await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, organizationId))),
      ...(await db.select().from(notifications).where(eq(notifications.organizationId, organizationId))),
      ...(await db.select().from(auditLogs).where(eq(auditLogs.organizationId, organizationId))),
    ];
    const text = JSON.stringify(rows);
    expect(text).not.toContain(CODE);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(KEPT.connect);
  }

  it("pauses for a code: the browser kept encrypted, 10 minutes, and every active admin of the company told", async () => {
    const admin2 = await member(fx.orgA.organizationId, "admin");
    const writer = await member(fx.orgA.organizationId, "capture");
    const gone = await member(fx.orgA.organizationId, "admin", "disabled");
    const before = Date.now();
    const id = await askedForCode(false);

    const after = await row(id);
    expect(after).toMatchObject({ status: "waiting_code", lastSignInOutcome: "code_asked", codeMode: "test" });
    expect(after.statusDetail).toMatch(/within 10 minutes/);
    expect(after.codeExpiresAt!.getTime() - before).toBeGreaterThanOrEqual(10 * 60_000 - 1000);
    expect(after.codeExpiresAt!.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    const ctx = { purpose: "portal_credential" as const, organizationId: fx.orgA.organizationId, subject: id };
    expect(JSON.parse(decryptSecret(after.codeBrowserCiphertext!, ctx))).toEqual(KEPT);
    expect(() => decryptSecret(after.codeBrowserCiphertext!, { ...ctx, organizationId: fx.orgB.organizationId })).toThrow(/auth_failed/);
    expect(browser.close).not.toHaveBeenCalled();

    const told = await db.select().from(notifications).where(eq(notifications.kind, "portal_code"));
    const mine = told.filter((n) => n.organizationId === fx.orgA.organizationId);
    expect(mine.map((n) => n.recipientUserId).sort()).toEqual([fx.orgA.userId, admin2].sort());
    expect(mine.map((n) => n.recipientUserId)).not.toContain(writer);
    expect(mine.map((n) => n.recipientUserId)).not.toContain(gone);
    expect(told.some((n) => n.organizationId === fx.orgB.organizationId)).toBe(false);
    expect(mine[0]).toMatchObject({ subject: "State bids asks for a sign-in code", linkPath: "/settings/portals" });

    // The person who clicked sees it on the ribbon, as the job's result, not as a failure.
    const [job] = await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, fx.orgA.organizationId));
    expect(job.status).toBe("done");
    expect(JSON.stringify(job)).toContain("State bids asks for a sign-in code. Enter it to continue.");
    // Waiting for a code: no second sign-in may start.
    expect(await startPortalSignInAction({ portalId: id })).toMatchObject({ ok: false, error: "This portal is waiting for a sign-in code." });
  });

  it("a code with no box to type it in still needs an admin, and the browser is not kept", async () => {
    const id = await addPortal();
    browser.signIn.mockResolvedValue({ outcome: "code_asked", message: "" });
    expect((await startPortalSignInAction({ portalId: id })).ok).toBe(true);
    await drain();
    expect(await row(id)).toMatchObject({ status: "needs_attention", codeBrowserCiphertext: null });
    expect((await row(id)).statusDetail).toMatch(/no box ForgeAXI can type the code into/);
  });

  it("types a test's code once into the kept browser, keeps the cookies, stops the browser and audits who, never the code", async () => {
    const id = await askedForCode(false);
    browser.code.mockResolvedValueOnce({ outcome: "code_refused", message: `Code ${CODE} is not right.` });
    const wrong = await enterPortalCodeAction({ portalId: id, code: ` ${CODE} ` });
    expect(wrong).toEqual({ ok: false, error: "State bids did not take that code. The portal said: “Code •••• is not right.” Check it and type it again." });
    expect(browser.code).toHaveBeenCalledWith(KEPT, CODE);
    expect(browser.close).not.toHaveBeenCalled();
    expect(await row(id)).toMatchObject({ status: "waiting_code" });
    expect((await row(id)).codeBrowserCiphertext).toMatch(/^fsb1\./);

    browser.code.mockResolvedValueOnce({ outcome: "signed_in", message: "", cookies: COOKIES });
    expect(await enterPortalCodeAction({ portalId: id, code: CODE })).toEqual({ ok: true, message: "Signed in to State bids with the code." });
    expect(browser.close).toHaveBeenCalledWith(KEPT);
    const after = await row(id);
    expect(after).toMatchObject({ status: "ready", lastSignInOutcome: "signed_in", codeBrowserCiphertext: null, codeExpiresAt: null, codeMode: null });
    expect(JSON.parse(decryptSecret(after.cookiesCiphertext!, { purpose: "portal_credential", organizationId: fx.orgA.organizationId, subject: id }))).toEqual(COOKIES);
    expect(await audits(fx.orgA.organizationId, "portal.code_entered")).toEqual([
      expect.objectContaining({ actor: fx.orgA.userId, mode: "test", outcome: "code_refused", readQueued: false }),
      expect.objectContaining({ actor: fx.orgA.userId, mode: "test", outcome: "signed_in", readQueued: false, cookiesKept: 1 }),
    ]);
    // Not waiting any more.
    expect(await enterPortalCodeAction({ portalId: id, code: CODE })).toEqual({ ok: false, error: "State bids is not waiting for a code now." });
    await codeLeftNowhere(fx.orgA.organizationId);
  });

  it("after a read's code, a background job reads the list in the same browser, with no password typed, and stops it", async () => {
    const id = await askedForCode(true);
    expect(browser.signIn).toHaveBeenCalledTimes(1);
    browser.code.mockResolvedValueOnce({ outcome: "signed_in", message: "", cookies: COOKIES });
    browser.gather.mockResolvedValueOnce({ pages: [{ url: "https://bids.example.gov/opps", title: "Bids", text: `Bids for ${USERNAME}`, links: [] }] });
    const res = await enterPortalCodeAction({ portalId: id, code: CODE });
    expect(res).toEqual({ ok: true, message: "Signed in to State bids with the code. Reading the list now; the finds appear in Scout." });
    expect(browser.close).not.toHaveBeenCalled();
    expect(browser.gather).not.toHaveBeenCalled();

    await drain();
    expect(browser.signIn).toHaveBeenCalledTimes(1);
    expect(browser.gather).toHaveBeenCalledWith(KEPT, { listUrl: null, maxPages: 20 });
    expect(browser.close).toHaveBeenCalledWith(KEPT);
    const gathered = ai.read.mock.calls[0][0] as { gathered: { pages: { text: string }[] }; by: string };
    // What the pages show is scrubbed of the username before the AI sees it.
    expect(gathered.gathered.pages[0].text).toBe("Bids for ••••");
    expect(gathered.by).toBe("person");
    expect(await row(id)).toMatchObject({ status: "ready", codeBrowserCiphertext: null });
    const jobs = await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, fx.orgA.organizationId));
    expect(jobs.map((j) => [j.status, (j.payload as Record<string, unknown>).resume ?? false])).toEqual(expect.arrayContaining([["done", true]]));
    await codeLeftNowhere(fx.orgA.organizationId);
  });

  it("company B can't type a code into A's portal, and a page being typed into can't be taken twice", async () => {
    const id = await askedForCode(false);
    as(fx.orgB);
    expect(await enterPortalCodeAction({ portalId: id, code: CODE })).toEqual({ ok: false, error: "That portal was not found." });
    expect(browser.code).not.toHaveBeenCalled();

    as(fx.orgA);
    let release: (v: unknown) => void = () => {};
    browser.code.mockReturnValueOnce(new Promise((r) => (release = r)));
    const first = enterPortalCodeAction({ portalId: id, code: CODE });
    await vi.waitFor(() => expect(browser.code).toHaveBeenCalledTimes(1));
    expect(await enterPortalCodeAction({ portalId: id, code: CODE })).toEqual({ ok: false, error: "Another admin is typing the code for State bids." });
    release({ outcome: "signed_in", message: "", cookies: [] });
    expect((await first).ok).toBe(true);
    expect(browser.code).toHaveBeenCalledTimes(1);
  });

  it("refuses a code that can't be one, and a fourth try in 15 minutes", async () => {
    const id = await askedForCode(false);
    expect(await enterPortalCodeAction({ portalId: id, code: "12" })).toEqual({ ok: false, error: "Type the code as the portal sent it: 4 to 12 letters or digits." });
    browser.code.mockResolvedValue({ outcome: "code_refused", message: "" });
    for (let i = 0; i < 3; i++) expect((await enterPortalCodeAction({ portalId: id, code: "111111" })).ok).toBe(false);
    expect(await enterPortalCodeAction({ portalId: id, code: "111111" })).toEqual({ ok: false, error: "A code was typed for State bids 3 times. Wait for its next read." });
    expect(browser.code).toHaveBeenCalledTimes(3);
  });

  it("after 10 minutes the code is refused, and the jobs cron stops the browser and frees the portal", async () => {
    const id = await askedForCode(false);
    const other = await (async () => {
      as(fx.orgB);
      const p = await askedForCode(false);
      as(fx.orgA);
      return p;
    })();
    await db.update(organizationPortals).set({ codeExpiresAt: new Date(Date.now() - 1000) }).where(eq(organizationPortals.id, id));
    expect(await enterPortalCodeAction({ portalId: id, code: CODE })).toEqual({ ok: false, error: "The 10 minutes to type the code for State bids are over. It waits for its next read." });
    expect(browser.code).not.toHaveBeenCalled();

    const swept = await sweepPortalCodeWaits();
    expect(swept.closed).toBeGreaterThanOrEqual(1);
    expect(browser.close).toHaveBeenCalledWith(KEPT);
    expect(await row(id)).toMatchObject({ status: "ready", codeBrowserCiphertext: null, codeExpiresAt: null });
    expect((await row(id)).statusDetail).toMatch(/No code was typed within 10 minutes/);
    expect(await audits(fx.orgA.organizationId, "portal.code_expired")).toEqual([expect.objectContaining({ actor: null, waitedMinutes: 10 })]);
    // A portal left waiting by a code typing that never finished (its page taken, never given back) is freed too.
    const stuck = await askedForCode(false, "https://other.example.gov/login");
    await db.update(organizationPortals).set({ codeBrowserCiphertext: null, codeExpiresAt: new Date(Date.now() - 1000) }).where(eq(organizationPortals.id, stuck));
    await sweepPortalCodeWaits();
    expect(await row(stuck)).toMatchObject({ status: "ready", codeExpiresAt: null });
    // Company B's portal still has its 10 minutes.
    expect(await row(other)).toMatchObject({ status: "waiting_code" });
    expect((await row(other)).codeBrowserCiphertext).not.toBeNull();
  });
});
