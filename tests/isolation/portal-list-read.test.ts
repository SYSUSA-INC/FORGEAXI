/**
 * BL-SCOUT-PORTAL-LOGIN part 2b — reading a signed-in portal's list into
 * Scout (design §6, §8, §9; §10 tests 3 and 4 for a read).
 *
 * Browserless and the AI are mocked (neither can be reached from a test);
 * the portal, secret-box, the job, the finds and the audit are real.
 * Asserts: the first read asks the AI which page is the list, keeps the
 * address the browser saw and reads it at once; later reads follow it
 * without the finder; finds land in Scout for the portal's company only,
 * as `portal_login`, skipping a solicitation already found from another
 * source and anything already read; a list the AI cannot find asks the
 * admin for its address, which must be on the portal's own site; the
 * company's AI allowance stops a read part way and says so; the nightly
 * read is queued for Ready portals only and runs with no person; and no
 * AI prompt, find, audit entry or job row carries the username or password
 * (a portal may greet its user by name).
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, organizationPortals, scoutCandidates } from "@/db/schema";
import { QuotaExceededError } from "@/lib/subscription-gates";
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

const mocks = vi.hoisted(() => ({ browser: vi.fn(), ai: vi.fn(), quota: vi.fn() }));
vi.mock("@/lib/portal-browser", async (orig) => ({
  ...(await orig<typeof import("@/lib/portal-browser")>()),
  portalBrowserConfigured: () => true,
  runPortalSignIn: (...a: unknown[]) => mocks.browser(...a),
}));
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  getAIProviderStatus: () => ({ active: { name: "anthropic", configured: true, reason: "" }, all: [] }),
  refuseIfOverCap: async () => undefined,
  completeStructuredForTenant: (...a: unknown[]) => mocks.ai(...a),
}));
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: async () => undefined,
  enforceQuota: async (...a: unknown[]) => mocks.quota(...a),
  refundQuota: async () => undefined,
}));

// Loaded after the mocks: imported first by the job runner, they would get the real browser.
import "@/lib/portal-read";
import { createPortalAction, setPortalListUrlAction, startPortalSignInAction } from "@/app/(app)/settings/portals/actions";
import { handlePortalRead, queueNightlyPortalReads } from "@/lib/portal-read";

const PASSWORD = `pw-${randomBytes(8).toString("hex")}`;
const USERNAME = `bids${randomBytes(4).toString("hex")}`;
const HOME = "https://bids.example.gov/home";
const LIST = "https://bids.example.gov/open-bids";
const page = (url: string, text: string, links: { text: string; href: string }[] = []) => ({ url, title: "Bids", text, links });
const bid = (n: string, title: string) => ({ title, agency: "Dept. of Transportation", solicitationNumber: n, responseDue: "2027-01-15", url: `https://bids.example.gov/bid/${n}`, naicsCode: "561720", setAside: "", summary: "" });

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-SCOUT-PORTAL-LOGIN part 2b — reading a portal into Scout", () => {
  let fx: TwoTenantFixture;
  const cleanups: (() => Promise<void>)[] = [];

  beforeEach(async () => {
    vi.stubEnv("FORGE_SECRET_KEYS", `k1:${randomBytes(32).toString("base64")}`);
    fx = await createTwoTenants("portal-list");
    for (const org of [fx.orgA, fx.orgB]) {
      const tier = await createTierAndSubscribe({ organizationId: org.organizationId, slug: `plist-${org.organizationId.slice(0, 8)}`, name: "Portals test", quotas: { portalsIncluded: 3, aiRequestsPerMonth: 1000 } });
      cleanups.push(tier.cleanup);
    }
    as(fx.orgA);
    mocks.browser.mockReset();
    mocks.ai.mockReset();
    mocks.quota.mockReset().mockResolvedValue(undefined);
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
  const finds = (organizationId: string) => db.select().from(scoutCandidates).where(eq(scoutCandidates.organizationId, organizationId));
  const reads = async (organizationId: string) =>
    (await db.select().from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, "portal.read")))).map((e) => e.metadata as Record<string, unknown>);
  const explore = () => ({
    outcome: "signed_in",
    message: "",
    cookies: [],
    landing: page(HOME, `Welcome ${USERNAME}. Your account.`, [
      { text: "Open bids", href: LIST },
      { text: "My profile", href: "https://bids.example.gov/me" },
    ]),
    candidates: [page(LIST, "RFP-2026-101 Janitorial services due 2027-01-15\nRFP-2026-102 Snow removal")],
  });
  const aiAnswer = (data: unknown) => ({ data, parseError: null });

  it("finds the list with the AI on the first read, keeps it, and reads it into Scout for this company only", async () => {
    const id = await addPortal();
    // A SAM.gov find with the same solicitation number is not found again.
    await db.insert(scoutCandidates).values({ organizationId: fx.orgA.organizationId, source: "org_naics", noticeId: "sam-1", title: "Snow removal", solicitationNumber: "RFP-2026-102" });
    mocks.browser.mockResolvedValue(explore());
    mocks.ai.mockImplementation(async (req: { toolName: string }) =>
      req.toolName === "record_portal_list_page" ? aiAnswer({ listUrl: LIST, reason: "It lists open bids." }) : aiAnswer({ bids: [bid("RFP-2026-101", "Janitorial services"), bid("RFP-2026-102", "Snow removal")] }),
    );

    const res = await startPortalSignInAction({ portalId: id, read: true });
    if (!res.ok) throw new Error(res.error);
    expect(mocks.browser).not.toHaveBeenCalled();
    await drain();

    expect(mocks.browser.mock.calls[0][0]).toMatchObject({ mode: "read", listUrl: null, maxPages: 20 });
    expect(mocks.ai.mock.calls.map((c) => c[0].feature)).toEqual(["portal_read", "portal_read"]);
    const after = await row(id);
    expect(after).toMatchObject({ status: "ready", listUrl: LIST, listUrlSource: "found", lastReadFinds: 1 });

    const mine = (await finds(fx.orgA.organizationId)).filter((f) => f.source === "portal_login");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ portalId: id, title: "Janitorial services", solicitationNumber: "RFP-2026-101", noticeId: `portal:${id}:RFP2026101`, uiLink: "https://bids.example.gov/bid/RFP-2026-101", noticeType: "Portal listing" });
    // Test 3: nothing for company B.
    expect(await finds(fx.orgB.organizationId)).toHaveLength(0);
    expect(await reads(fx.orgA.organizationId)).toEqual([expect.objectContaining({ by: "person", listFound: true, pages: 1, finds: 2, created: 1, duplicates: 1, aiRequests: 2 })]);

    // Test 4: the username (greeted on the page) and the password reach no prompt, find, audit entry or job row.
    const jobs = await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, fx.orgA.organizationId));
    const audits = await db.select().from(auditLogs).where(eq(auditLogs.organizationId, fx.orgA.organizationId));
    const plain = JSON.stringify({ prompts: mocks.ai.mock.calls, finds: mine, jobs, audits });
    expect(plain).not.toContain(PASSWORD);
    expect(plain).not.toContain(USERNAME);
    expect(JSON.stringify(mocks.ai.mock.calls[0][0].messages)).toContain("Welcome ••••");

    // The next read follows the kept list without the finder, and adds nothing already read.
    mocks.browser.mockResolvedValue({ outcome: "signed_in", message: "", cookies: [], pages: [page(LIST, "RFP-2026-101 Janitorial services")] });
    mocks.ai.mockClear();
    expect((await startPortalSignInAction({ portalId: id, read: true })).ok).toBe(true);
    await drain();
    expect(mocks.browser.mock.calls[1][0]).toMatchObject({ mode: "read", listUrl: LIST });
    expect(mocks.ai.mock.calls.map((c) => c[0].toolName)).toEqual(["record_portal_list"]);
    expect((await finds(fx.orgA.organizationId)).filter((f) => f.source === "portal_login")).toHaveLength(1);
  });

  it("asks the admin for the list when the AI cannot find it, and keeps the address on the portal's own site only", async () => {
    const id = await addPortal();
    mocks.browser.mockResolvedValue(explore());
    // An address the browser never saw is not kept.
    mocks.ai.mockResolvedValue(aiAnswer({ listUrl: "https://elsewhere.example.com/bids", reason: "Guess." }));
    expect((await startPortalSignInAction({ portalId: id, read: true })).ok).toBe(true);
    await drain();
    const after = await row(id);
    expect(after.status).toBe("needs_attention");
    expect(after.statusDetail).toMatch(/^Show us the list/);
    expect(after.listUrl).toBeNull();
    expect(await finds(fx.orgA.organizationId)).toHaveLength(0);

    expect(await setPortalListUrlAction({ portalId: id, listUrl: "https://elsewhere.example.com/bids" })).toEqual({ ok: false, error: "The list must be on the portal's own site (example.gov)." });
    as(fx.orgB);
    expect(await setPortalListUrlAction({ portalId: id, listUrl: LIST })).toEqual({ ok: false, error: "That portal was not found." });
    as(fx.orgA);
    expect((await setPortalListUrlAction({ portalId: id, listUrl: LIST })).ok).toBe(true);
    expect(await row(id)).toMatchObject({ status: "ready", statusDetail: "", listUrl: LIST, listUrlSource: "admin" });
  });

  it("stops at the company's AI allowance and says so", async () => {
    const id = await addPortal();
    await db.update(organizationPortals).set({ listUrl: LIST, listUrlSource: "admin" }).where(eq(organizationPortals.id, id));
    mocks.browser.mockResolvedValue({ outcome: "signed_in", message: "", cookies: [], pages: [page(LIST, "RFP-2026-101 Janitorial services")] });
    mocks.quota.mockRejectedValue(new QuotaExceededError("aiRequestsPerMonth", 10, 10, "Silver"));
    expect((await startPortalSignInAction({ portalId: id, read: true })).ok).toBe(true);
    await drain();
    expect(mocks.ai).not.toHaveBeenCalled();
    const after = await row(id);
    expect(after.status).toBe("ready");
    expect(after.statusDetail).toMatch(/^Not read in full: /);
    expect(await reads(fx.orgA.organizationId)).toEqual([expect.objectContaining({ aiRequests: 0, created: 0, limited: expect.any(String) })]);
  });

  it("queues the nightly read for Ready portals only and runs it with no person", async () => {
    const ready = await addPortal();
    const paused = await addPortal("https://paused.example.gov/login");
    const fresh = await addPortal("https://fresh.example.gov/login");
    await db.update(organizationPortals).set({ status: "paused" }).where(eq(organizationPortals.id, paused));
    await db.update(organizationPortals).set({ lastReadAt: new Date(), listUrl: LIST }).where(eq(organizationPortals.id, fresh));
    await db.update(organizationPortals).set({ listUrl: LIST, listUrlSource: "found" }).where(eq(organizationPortals.id, ready));
    as(fx.orgB);
    const other = await addPortal("https://other.example.gov/login");

    await queueNightlyPortalReads();
    const queuedA = await db.select().from(backgroundJobs).where(and(eq(backgroundJobs.organizationId, fx.orgA.organizationId), eq(backgroundJobs.kind, "portal_read")));
    expect(queuedA.map((j) => j.resourceId)).toEqual([ready]);
    expect(queuedA[0]).toMatchObject({ requestedByUserId: null, maxAttempts: 1, payload: expect.objectContaining({ mode: "read" }) });
    const queuedB = await db.select().from(backgroundJobs).where(and(eq(backgroundJobs.organizationId, fx.orgB.organizationId), eq(backgroundJobs.kind, "portal_read")));
    expect(queuedB.map((j) => j.resourceId)).toEqual([other]);
    // Queued twice, it is not doubled.
    await queueNightlyPortalReads();
    expect(await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, fx.orgA.organizationId))).toHaveLength(1);

    mocks.browser.mockResolvedValue({ outcome: "signed_in", message: "", cookies: [], pages: [page(LIST, "RFP-2026-301 Paving")] });
    mocks.ai.mockResolvedValue(aiAnswer({ bids: [bid("RFP-2026-301", "Paving")] }));
    await handlePortalRead(queuedA[0]!);
    expect((await finds(fx.orgA.organizationId)).map((f) => f.title)).toEqual(["Paving"]);
    expect(await finds(fx.orgB.organizationId)).toHaveLength(0);
    expect(await reads(fx.orgA.organizationId)).toEqual([expect.objectContaining({ by: "schedule", created: 1 })]);
  });
});
