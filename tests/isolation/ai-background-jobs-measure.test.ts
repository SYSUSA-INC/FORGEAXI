/**
 * BL-STAB-15 part 3c — the Outcome tab's "Run protest check", "Run AI
 * competitor analysis" and "Draft lessons" run as background jobs, and
 * the lessons drafted when an outcome is saved run after the save.
 *
 * Two tenants. Asserts: each click queues its job and returns before the
 * work runs, and the job runs the same work for the person who started
 * it and links to the Outcome tab; a refusal fails the job once, without
 * a retry; Draft lessons still needs the Capture or Admin role at the
 * click; another tenant cannot start a job on A's proposal; saving a
 * lost outcome returns before its lessons are drafted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJobs } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const session = vi.hoisted(() => ({
  user: { id: "", email: "a@example.test", name: "A", isSuperadmin: false as boolean, organizationId: "", role: "admin" as string },
}));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => session.user,
  requireCurrentOrg: async () => ({ user: session.user, organizationId: session.user.organizationId, isImpersonating: false }),
  getSessionUser: async () => session.user,
}));

const protest = vi.fn();
vi.mock("@/lib/protest-check", () => ({ runProtestCheck: (...a: unknown[]) => protest(...a) }));
const winner = vi.fn();
vi.mock("@/lib/winner-analysis", () => ({ runWinnerAnalysis: (...a: unknown[]) => winner(...a) }));
const lessons = vi.fn();
vi.mock("@/lib/lessons-draft", () => ({ draftLessonsForProposal: (...a: unknown[]) => lessons(...a) }));

import { startAiJob } from "@/lib/ai-jobs";
import { startDraftLessonsAction } from "@/app/(app)/proposals/[id]/outcome/lessons-actions";
import { saveOutcomeAction } from "@/app/(app)/proposals/[id]/outcome/actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 part 3c — the Outcome tab's AI buttons in the background", () => {
  let fx: TwoTenantFixture;
  const actorA = () => ({ userId: fx.orgA.userId, email: "a@example.test" });
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const outcomeHref = () => `/proposals/${fx.orgA.proposalId}/outcome`;

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-measure");
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    session.user.role = "admin";
    protest.mockReset().mockImplementation(async () => ({ ok: true, check: { riskTier: "colorable", grounds: [{}, {}], stubbed: false } }));
    winner.mockReset().mockImplementation(async () => ({ ok: true, competitorAwardsFound: 1, analysis: { stubbed: true } }));
    lessons.mockReset().mockImplementation(async () => ({ ok: true, drafted: 3, skipped: 0 }));
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("runs the protest check as a job for the person who started it", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_protest", resourceId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    expect(protest).not.toHaveBeenCalled();
    await drain();
    expect(protest).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, actor: { userId: fx.orgA.userId, email: expect.any(String) } });
    expect(await jobRow(started.job.id)).toMatchObject({ status: "done", result: { message: "Risk tier Colorable, with 2 grounds.", href: outcomeHref() } });
  });

  it("runs the competitor analysis as a job, and fails it once when it refuses", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_winner", resourceId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(await jobRow(started.job.id)).toMatchObject({ status: "done", result: { message: "1 USAspending award found for the competitor. (stub mode)", href: outcomeHref() } });

    winner.mockImplementation(async () => ({ ok: false, error: "Winner analysis limit (5/hour) reached for this proposal. Retry in 12 min." }));
    const again = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "proposal_winner", resourceId: fx.orgA.proposalId });
    if (!again.ok) throw new Error(again.error);
    await drain();
    expect(winner).toHaveBeenCalledTimes(2);
    expect(await jobRow(again.job.id)).toMatchObject({ status: "failed", error: "Winner analysis limit (5/hour) reached for this proposal. Retry in 12 min." });
  });

  it("drafts lessons as a job, and only for Capture or Admin", async () => {
    session.user.role = "viewer";
    expect(await startDraftLessonsAction({ proposalId: fx.orgA.proposalId })).toEqual({ ok: false, error: "Capture or Admin role needed to draft lessons." });
    expect(background).toHaveLength(0);

    session.user.role = "capture";
    const started = await startDraftLessonsAction({ proposalId: fx.orgA.proposalId });
    if (!started.ok) throw new Error(started.error);
    expect(lessons).not.toHaveBeenCalled();
    await drain();
    expect(lessons).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, actor: { userId: fx.orgA.userId, email: expect.any(String) } });
    expect(await jobRow(started.job.id)).toMatchObject({ status: "done", result: { message: "3 lessons proposed. Confirm, edit or retire each.", href: outcomeHref() } });
  });

  it("refuses another tenant's proposal", async () => {
    for (const kind of ["proposal_protest", "proposal_winner", "proposal_lessons"] as const) {
      expect(await startAiJob({ organizationId: fx.orgB.organizationId, actor: { userId: fx.orgB.userId }, kind, resourceId: fx.orgA.proposalId })).toEqual({ ok: false, error: "Proposal not found." });
    }
    session.user.id = fx.orgB.userId;
    session.user.organizationId = fx.orgB.organizationId;
    expect(await startDraftLessonsAction({ proposalId: fx.orgA.proposalId })).toEqual({ ok: false, error: "Proposal not found." });
    expect(background).toHaveLength(0);
  });

  it("saves a lost outcome before its lessons are drafted", async () => {
    const form = new FormData();
    form.set("outcomeType", "lost");
    const saved = await saveOutcomeAction(fx.orgA.proposalId, form);
    expect(saved).toEqual({ ok: true });
    expect(lessons).not.toHaveBeenCalled();
    await drain();
    expect(lessons).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, actor: { userId: fx.orgA.userId, email: "a@example.test" } });
  });
});
