/**
 * BL-STAB-15 part 4a — the Scout's Search and "Search every open notice",
 * Getting started's first scout run and the Bid inbox's "Read the bids"
 * run as background jobs.
 *
 * Two tenants. Asserts: a click queues the job and returns before the
 * scout (or the read) runs; the job runs it for the person who started
 * it, with the bar's criteria or the backfill, audits `scout.run` and
 * links to the Scout tab; a second click joins the open search; saving
 * Getting started with the scout ticked starts the same job; another
 * tenant cannot read A's email.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, inboundEmails } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({ user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false, organizationId: "", role: "admin" } }));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  requireOrgAdmin: async () => session.user,
  getSessionUser: async () => session.user,
}));

const SUMMARY = { runId: null, searches: 2, found: 7, created: 3, triaged: 3, skippedGated: 0, errors: 0, stubbed: false, note: "" };
const scout = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/lib/scout", async (orig) => ({
  ...(await orig<typeof import("@/lib/scout")>()),
  runScoutForOrganization: (...a: unknown[]) => scout.run(...a),
}));
const inbound = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/inbound-bids", async (orig) => ({
  ...(await orig<typeof import("@/lib/inbound-bids")>()),
  readInboundEmail: (...a: unknown[]) => inbound.read(...a),
}));

// Loaded here, after the mocks: imported first by the job runner, it would get the real scout.
import "@/lib/ai-jobs-scout";
import { startScoutRunAction } from "@/app/(app)/opportunities/scout/actions";
import { startReadBidsAction } from "@/app/(app)/opportunities/scout/inbox-actions";
import { applyOnboardingProposalAction } from "@/app/(app)/getting-started-actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 part 4a — the Scout in the background", () => {
  let fx: TwoTenantFixture;
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const scoutAudits = async () =>
    db
      .select({ actorUserId: auditLogs.actorUserId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(and(eq(auditLogs.organizationId, fx.orgA.organizationId), eq(auditLogs.action, "scout.run")));

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-scout");
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    scout.run.mockReset().mockResolvedValue(SUMMARY);
    inbound.read.mockReset().mockResolvedValue({ ok: true, bids: 2, created: 1 });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("queues the bar's Search and runs it with its criteria as a job", async () => {
    const started = await startScoutRunAction({ keywords: "zero trust, help desk", extraNaics: "541512", postedDaysBack: 7 });
    if (!started.ok) throw new Error(started.error);
    expect(scout.run).not.toHaveBeenCalled();
    // A second click while it runs joins it.
    const again = await startScoutRunAction(undefined, { backfill: true });
    expect(again).toMatchObject({ ok: true, reused: true });
    await drain();
    expect(scout.run).toHaveBeenCalledTimes(1);
    expect(scout.run).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: fx.orgA.organizationId,
        trigger: "manual",
        requestedByUserId: fx.orgA.userId,
        criteria: { keywords: ["zero trust", "help desk"], extraNaics: ["541512"], postedDaysBack: 7 },
      }),
    );
    expect(await jobRow(started.job.id)).toMatchObject({
      status: "done",
      resourceId: fx.orgA.organizationId,
      result: { message: "Found 7, 3 new, 3 reviewed by the AI.", href: "/pipeline/identify?tab=scout" },
    });
    const audits = await scoutAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorUserId: fx.orgA.userId, metadata: { oneOff: true, backfill: false, found: 7 } });
  });

  it("runs 'Search every open notice' as a backfill", async () => {
    const started = await startScoutRunAction(undefined, { backfill: true });
    if (!started.ok) throw new Error(started.error);
    await drain();
    const args = scout.run.mock.calls[0]![0] as Record<string, unknown>;
    expect(args.backfill).toBe(true);
    expect(args.criteria).toBeUndefined();
    expect((await jobRow(started.job.id)).result.message).toBe("Read everything still open in your codes: 7 found, 3 new.");
  });

  it("starts the first scout run from Getting started after the save returns", async () => {
    const res = await applyOnboardingProposalAction({ scoutKeywords: ["zero trust"] }, true);
    if (!res.ok || !("scoutJob" in res)) throw new Error("not saved");
    expect(res.scoutJob).toMatchObject({ kind: "scout_run", open: true });
    expect(scout.run).not.toHaveBeenCalled();
    await drain();
    expect(scout.run).toHaveBeenCalledTimes(1);
    expect((await scoutAudits())[0]!.metadata).toMatchObject({ via: "onboarding" });

    const none = await applyOnboardingProposalAction({ scoutKeywords: ["help desk"] }, false);
    expect(none).toMatchObject({ ok: true, scoutJob: null });
    expect(background).toHaveLength(0);
  });

  it("reads an email's bids as a job, and refuses another tenant's email", async () => {
    const [email] = await db
      .insert(inboundEmails)
      .values({ organizationId: fx.orgA.organizationId, providerMessageId: "m-1", subject: "New bid: help desk" })
      .returning({ id: inboundEmails.id });
    const started = await startReadBidsAction(email!.id);
    if (!started.ok) throw new Error(started.error);
    expect(inbound.read).not.toHaveBeenCalled();
    await drain();
    expect(inbound.read).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, emailId: email!.id, force: true }));
    expect(await jobRow(started.job.id)).toMatchObject({
      status: "done",
      result: { message: "2 bids read; 1 new on the All tab.", href: "/pipeline/identify?tab=scout&source=portals" },
    });

    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await startReadBidsAction(email!.id)).toEqual({ ok: false, error: "Email not found." });
    expect(background).toHaveLength(0);
  });
});
