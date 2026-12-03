/**
 * BL-STAB-15 part 1 — AI work a person starts runs as a background job.
 *
 * Two tenants. Asserts: a click queues the job and returns before the
 * work runs; a second click joins the open job; another tenant cannot
 * start one on A's opportunity, nor see, list or mark A's jobs; the
 * finished job leaves the ribbon's words, an inbox notification for the
 * starter and shows on the ribbon until seen; a failed first run is run
 * once more at once (decision B) and a second failure is reported; a
 * refusal (a monthly limit) shows at once and queues nothing; the jobs
 * cron presumes an AI run dead after six minutes, re-queues it once and
 * fails it on the second death; the capability matrix Build runs as a
 * job and leaves its summary.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJobs, notifications, opportunityCapabilityMatrices, solicitations } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

// The work a click hands to the background is captured, so each test runs it when it chooses.
const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => ({ ok: true })) }));

const analysis = vi.fn();
vi.mock("@/lib/opportunity-analysis", () => ({ runAnalysis: (...a: unknown[]) => analysis(...a) }));

let live = false;
const overCap = vi.fn(async () => undefined);
vi.mock("@/lib/ai", async (orig) => {
  const real = await orig<typeof import("@/lib/ai")>();
  return {
    ...real,
    getAIProviderStatus: () => ({ ...real.getAIProviderStatus(), active: { ...real.getAIProviderStatus().active, name: live ? "anthropic" : "stub" } }),
    refuseIfOverCap: (...a: unknown[]) => overCap(...(a as [])),
    completeStructuredForTenant: vi.fn(async (o: { messages: { content: string }[] }) => {
      const refs = [...o.messages[0]!.content.matchAll(/^- \[([^\]]+)\]/gm)].map((m) => m[1]!);
      return { stubbed: false, data: { questions: refs.map((ref) => ({ text: `Capability for ${ref}`, refs: [ref], kind: "shall" as const, area: "Technical" })) }, provider: "test", model: "test", viaTool: true };
    }),
  };
});
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: vi.fn(async () => undefined),
  enforceQuota: vi.fn(async () => ({ used: 0, limit: 0 })),
  refundQuota: vi.fn(async () => undefined),
}));

import { listMyAiJobs, loadResourceJob, markAiJobsSeen, startAiJob } from "@/lib/ai-jobs";
import { runJobsCron } from "@/lib/jobs";
import { QuotaExceededError } from "@/lib/subscription-gates";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 — AI work in the background", () => {
  let fx: TwoTenantFixture;
  const actorA = () => ({ userId: fx.orgA.userId, email: "a@example.test" });
  const startA = () => startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "opportunity_analysis", opportunityId: fx.orgA.opportunityId });
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const inbox = async () =>
    db.select().from(notifications).where(and(eq(notifications.organizationId, fx.orgA.organizationId), eq(notifications.kind, "ai_job_finished")));

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-jobs");
    background.length = 0;
    live = false;
    overCap.mockReset();
    overCap.mockImplementation(async () => undefined);
    analysis.mockReset();
    analysis.mockImplementation(async () => ({ ok: true, id: "r", version: 3 }));
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("returns before the work runs; a second click joins the open job", async () => {
    const first = await startA();
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.job.open).toBe(true);
    expect(first.job.mine).toBe(true);
    expect(analysis).not.toHaveBeenCalled();
    expect(background).toHaveLength(1);

    const second = await startA();
    expect(second).toMatchObject({ ok: true, reused: true, job: { id: first.job.id } });
    expect(background).toHaveLength(1);

    await drain();
    expect(analysis).toHaveBeenCalledTimes(1);
    const row = await jobRow(first.job.id);
    expect(row.status).toBe("done");
    expect(row.result).toMatchObject({ message: "Analysis Report v3, with the PWin and the call.", href: `/opportunities/${fx.orgA.opportunityId}/analysis` });
  });

  it("tells the starter (inbox and ribbon) until they have seen it; tenant B sees and marks nothing", async () => {
    const started = await startA();
    if (!started.ok) throw new Error(started.error);
    await drain();

    const notes = await inbox();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ recipientUserId: fx.orgA.userId, linkPath: `/opportunities/${fx.orgA.opportunityId}/analysis` });
    expect(notes[0]!.subject).toMatch(/^The analysis for “.*” is ready$/);

    const ribbon = await listMyAiJobs({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId });
    expect(ribbon.map((j) => [j.id, j.status, j.seen])).toEqual([[started.job.id, "done", false]]);

    expect(await listMyAiJobs({ organizationId: fx.orgB.organizationId, userId: fx.orgB.userId })).toEqual([]);
    expect(await loadResourceJob({ organizationId: fx.orgB.organizationId, userId: fx.orgB.userId, kind: "opportunity_analysis", resourceId: fx.orgA.opportunityId })).toBeNull();
    expect(await markAiJobsSeen({ organizationId: fx.orgB.organizationId, userId: fx.orgB.userId, ids: [started.job.id] })).toBe(0);
    expect(await markAiJobsSeen({ organizationId: fx.orgA.organizationId, userId: fx.orgB.userId, ids: [started.job.id] })).toBe(0);

    expect(await markAiJobsSeen({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, ids: [started.job.id] })).toBe(1);
    expect(await listMyAiJobs({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId })).toEqual([]);
  });

  it("refuses another tenant's opportunity", async () => {
    const res = await startAiJob({ organizationId: fx.orgB.organizationId, actor: { userId: fx.orgB.userId }, kind: "opportunity_analysis", opportunityId: fx.orgA.opportunityId });
    expect(res).toEqual({ ok: false, error: "Opportunity not found." });
    expect(background).toHaveLength(0);
  });

  it("runs a failed first run once more at once (decision B)", async () => {
    analysis.mockImplementationOnce(async () => {
      throw new Error("AI service timed out");
    });
    const started = await startA();
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(analysis).toHaveBeenCalledTimes(2);
    expect(await jobRow(started.job.id)).toMatchObject({ status: "done", attempts: 2 });
  });

  it("reports a second failure as a job that didn't finish", async () => {
    analysis.mockImplementation(async () => {
      throw new Error("AI service timed out");
    });
    const started = await startA();
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(analysis).toHaveBeenCalledTimes(2);
    expect(await jobRow(started.job.id)).toMatchObject({ status: "failed", attempts: 2 });
    const [note] = await inbox();
    expect(note!.subject).toMatch(/didn't finish$/);
    expect(note!.body).toContain("AI service timed out");
    const view = await loadResourceJob({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "opportunity_analysis", resourceId: fx.orgA.opportunityId });
    expect(view).toMatchObject({ open: false, status: "failed" });
  });

  it("a refusal (a monthly limit) shows at once and queues nothing", async () => {
    live = true;
    overCap.mockImplementation(async () => {
      throw new QuotaExceededError("aiRequestsPerMonth", 5, 5, "gold", "You have used your 5 AI requests this month.");
    });
    const res = await startA();
    expect(res).toEqual({ ok: false, error: "You have used your 5 AI requests this month." });
    expect(background).toHaveLength(0);
    expect(await loadResourceJob({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "opportunity_analysis", resourceId: fx.orgA.opportunityId })).toBeNull();
  });

  it("the jobs cron presumes a run dead after six minutes: once re-run, then failed and reported", async () => {
    const started = await startA();
    if (!started.ok) throw new Error(started.error);
    background.length = 0; // the instance "died" before running it
    const now = new Date();
    const died = (attempts: number) =>
      db
        .update(backgroundJobs)
        .set({ status: "running", attempts, startedAt: new Date(now.getTime() - 7 * 60_000) })
        .where(eq(backgroundJobs.id, started.job.id));

    await died(1);
    let tick = await runJobsCron({ organizationIds: [fx.orgA.organizationId], now });
    expect(tick.recovered).toBe(1);
    expect(await jobRow(started.job.id)).toMatchObject({ status: "done", attempts: 2 });

    await db.update(backgroundJobs).set({ seenAt: null }).where(eq(backgroundJobs.id, started.job.id));
    await db.delete(notifications).where(eq(notifications.organizationId, fx.orgA.organizationId));
    await died(2);
    tick = await runJobsCron({ organizationIds: [fx.orgA.organizationId], now });
    expect(tick.abandoned).toBe(1);
    expect(await jobRow(started.job.id)).toMatchObject({ status: "failed" });
    const [note] = await inbox();
    expect(note!.body).toMatch(/stopped part way/);
  });

  it("a run under six minutes old is left alone", async () => {
    const started = await startA();
    if (!started.ok) throw new Error(started.error);
    background.length = 0;
    const now = new Date();
    await db.update(backgroundJobs).set({ status: "running", attempts: 1, startedAt: new Date(now.getTime() - 5 * 60_000) }).where(eq(backgroundJobs.id, started.job.id));
    const tick = await runJobsCron({ organizationIds: [fx.orgA.organizationId], now });
    expect(tick.recovered + tick.abandoned).toBe(0);
    expect((await jobRow(started.job.id)).status).toBe("running");
  });

  it("builds the capability matrix as a job and leaves its summary", async () => {
    await db.insert(solicitations).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgA.opportunityId,
      title: "RFP",
      parseStatus: "parsed",
      extractedRequirements: [1, 2].map((i) => ({ kind: "shall" as const, ref: `C.${i}`, text: `The contractor shall deliver item ${i}.` })),
    });
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "capability_matrix_build", opportunityId: fx.orgA.opportunityId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("done");
    expect(row.result.message).toMatch(/required capabilities listed/);
    const [matrix] = await db
      .select()
      .from(opportunityCapabilityMatrices)
      .where(and(eq(opportunityCapabilityMatrices.organizationId, fx.orgA.organizationId), eq(opportunityCapabilityMatrices.opportunityId, fx.orgA.opportunityId)));
    expect(matrix!.questions.length).toBeGreaterThan(0);
  });
});
