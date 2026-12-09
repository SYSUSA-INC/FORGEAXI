/**
 * BL-STAB-15 part 3a — a proposal's "Build outline", "Scan now" and
 * "Mine into Brain", and a review's "Summarise this round", run as
 * background jobs.
 *
 * Two tenants. Asserts: each click queues its job and returns before the
 * work runs, and the job runs the same work for the person who started
 * it; the outline is metered like a draft and refunded when it fails;
 * another tenant cannot start a job on A's proposal or review, nor read
 * A's jobs; a review's job links to the review under its proposal, even
 * when it failed. BL-STAB-15 part 3b — a new proposal's outline from
 * Section L runs as the same job in "create" mode, and the new matrix
 * rows are mapped after it, built or not.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJobs, proposalReviews } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const gates = { ensureFeature: vi.fn(), enforceQuota: vi.fn(), refundQuota: vi.fn() };
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: (...a: unknown[]) => gates.ensureFeature(...a),
  enforceQuota: (...a: unknown[]) => gates.enforceQuota(...a),
  refundQuota: (...a: unknown[]) => gates.refundQuota(...a),
}));
const bootstrap = vi.fn();
vi.mock("@/lib/proposal-bootstrap", () => ({ bootstrapProposal: (...a: unknown[]) => bootstrap(...a) }));
const scan = vi.fn();
vi.mock("@/lib/proposal-scan-run", () => ({ runProposalScan: (...a: unknown[]) => scan(...a) }));
const harvest = vi.fn();
vi.mock("@/lib/proposal-harvest", () => ({ harvestProposal: (...a: unknown[]) => harvest(...a) }));
const automap = vi.fn();
vi.mock("@/lib/compliance-automap", () => ({ autoMapNewProposal: (...a: unknown[]) => automap(...a) }));
const summarize = vi.fn();
vi.mock("@/lib/review-summary", () => ({ summarizeReview: (...a: unknown[]) => summarize(...a) }));

import { loadResourceJob, startAiJob } from "@/lib/ai-jobs";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

const record = (applied: Record<string, unknown>) => ({
  ok: true,
  record: {
    sections: [{}, {}, {}],
    applied: { sectionsInserted: 2, sectionsUpdated: 1, sectionsRemoved: 0, sectionsKept: 0, themesSeeded: true, dueDateSet: false, ...applied },
  },
});

describe("BL-STAB-15 part 3a — Develop's AI buttons in the background", () => {
  let fx: TwoTenantFixture;
  let reviewId: string;
  const actorA = () => ({ userId: fx.orgA.userId, email: "a@example.test" });
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-develop");
    background.length = 0;
    for (const g of Object.values(gates)) g.mockReset().mockResolvedValue(undefined);
    bootstrap.mockReset().mockImplementation(async () => record({}));
    scan.mockReset().mockImplementation(async () => ({ ok: true, overallScore: "needs_work", sectionIssues: [{}, {}], topRecommendations: [{}] }));
    harvest.mockReset().mockImplementation(async () => ({ ok: true, artifactId: "11111111-1111-4111-8111-111111111111", reused: false, candidateCount: 1, embeddedChunks: 7 }));
    automap.mockReset().mockResolvedValue(undefined);
    summarize.mockReset().mockImplementation(async () => ({ ok: true, stubbed: false, fallback: false, summary: { mustFix: ["a", "b"], nextSteps: ["c"] } }));
    const [r] = await db.insert(proposalReviews).values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, color: "pink" }).returning({ id: proposalReviews.id });
    reviewId = r!.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("builds the outline as a job, metered like a draft, for the person who started it", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_outline", resourceId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    expect(bootstrap).not.toHaveBeenCalled();
    await drain();
    expect(gates.enforceQuota).toHaveBeenCalledWith(fx.orgA.organizationId, "aiRequestsPerMonth");
    expect(bootstrap).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, mode: "rebuild", actor: { userId: fx.orgA.userId, email: expect.any(String) } });
    expect(await jobRow(started.job.id)).toMatchObject({
      status: "done",
      result: { message: "3 sections from Section L · 2 added, 1 refreshed, 0 empty removed, 0 written kept · win themes proposed.", href: `/proposals/${fx.orgA.proposalId}` },
    });
    expect(gates.refundQuota).not.toHaveBeenCalled();
  });

  it("refunds the outline's request when the build refuses, and does not run it again", async () => {
    bootstrap.mockImplementation(async () => ({ ok: false, error: "No parsed solicitation with Section L." }));
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_outline", resourceId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(bootstrap).toHaveBeenCalledTimes(1);
    expect(gates.refundQuota).toHaveBeenCalledWith(fx.orgA.organizationId, "aiRequestsPerMonth");
    expect(await jobRow(started.job.id)).toMatchObject({ status: "failed", error: "No parsed solicitation with Section L." });
  });

  it("builds a new proposal's outline in create mode, then maps its rows, built or not", async () => {
    const opts = { mode: "create", automap: true };
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_outline", resourceId: fx.orgA.proposalId, options: opts });
    if (!started.ok) throw new Error(started.error);
    expect(automap).not.toHaveBeenCalled();
    await drain();
    expect(bootstrap).toHaveBeenCalledWith(expect.objectContaining({ mode: "create" }));
    expect(automap).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, actor: { id: fx.orgA.userId, email: expect.any(String) } });
    expect(bootstrap.mock.invocationCallOrder[0]!).toBeLessThan(automap.mock.invocationCallOrder[0]!);

    bootstrap.mockImplementation(async () => ({ ok: false, error: "Section L could not be read." }));
    const again = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_outline", resourceId: fx.orgA.proposalId, options: opts });
    if (!again.ok) throw new Error(again.error);
    await drain();
    expect(automap).toHaveBeenCalledTimes(2);
    expect(await jobRow(again.job.id)).toMatchObject({ status: "failed", error: "Section L could not be read. The proposal keeps its template's outline." });
  });

  it("runs the health scan and the Brain mining as jobs and says what they found", async () => {
    const s = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_scan", resourceId: fx.orgA.proposalId });
    const m = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_mine", resourceId: fx.orgA.proposalId });
    if (!s.ok || !m.ok) throw new Error("not started");
    expect(scan).not.toHaveBeenCalled();
    await drain();
    expect(scan).toHaveBeenCalledWith(fx.orgA.organizationId, fx.orgA.proposalId);
    expect((await jobRow(s.job.id)).result.message).toBe("Needs work, with 2 section issues and 1 recommendation.");
    expect(harvest).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, actor: { userId: fx.orgA.userId, email: expect.any(String) } });
    expect((await jobRow(m.job.id)).result).toEqual({
      message: "Harvested into the Brain: 1 candidate entry ready for review, 7 chunks embedded.",
      href: "/knowledge-base/import/11111111-1111-4111-8111-111111111111",
    });
  });

  it("writes the round debrief as a job that links to the review under its proposal", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "review_summary", resourceId: reviewId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(summarize).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, reviewId, actor: { userId: fx.orgA.userId, email: expect.any(String) } });
    expect((await jobRow(started.job.id)).result).toEqual({ message: "2 must-fix items and 1 next step.", href: `/proposals/${fx.orgA.proposalId}/reviews/${reviewId}` });

    summarize.mockImplementation(async () => ({ ok: false, error: "Review not found." }));
    const again = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "review_summary", resourceId: reviewId });
    if (!again.ok) throw new Error(again.error);
    await drain();
    const view = await loadResourceJob({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "review_summary", resourceId: reviewId });
    expect(view).toMatchObject({ status: "failed", href: `/proposals/${fx.orgA.proposalId}/reviews/${reviewId}` });
  });

  it("refuses another tenant's proposal and review, and never shows it A's jobs", async () => {
    const actorB = { userId: fx.orgB.userId };
    for (const kind of ["proposal_outline", "proposal_scan", "proposal_mine"] as const) {
      expect(await startAiJob({ organizationId: fx.orgB.organizationId, actor: actorB, kind, resourceId: fx.orgA.proposalId })).toEqual({ ok: false, error: "Proposal not found." });
    }
    expect(await startAiJob({ organizationId: fx.orgB.organizationId, actor: actorB, kind: "review_summary", resourceId: reviewId })).toEqual({ ok: false, error: "Review not found." });
    expect(background).toHaveLength(0);

    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_scan", resourceId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    expect(await loadResourceJob({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "proposal_scan", resourceId: fx.orgA.proposalId })).toMatchObject({ id: started.job.id, open: true, mine: true });
    expect(await loadResourceJob({ organizationId: fx.orgB.organizationId, userId: fx.orgB.userId, kind: "proposal_scan", resourceId: fx.orgA.proposalId })).toBeNull();
  });
});
