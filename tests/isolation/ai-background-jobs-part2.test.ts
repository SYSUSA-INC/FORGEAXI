/**
 * BL-STAB-15 part 2a — the pursuit brief, Suggest answers, the document
 * review and its questionnaire run as background jobs.
 *
 * Two tenants. Asserts: each click queues its job and returns before the
 * work runs, and the job runs the same work for the person who started
 * it; what the run would refuse (a document not parsed, a questionnaire
 * before its review) is said at the click and queues nothing; another
 * tenant cannot start a job on A's solicitation or read A's jobs; the
 * brief's "regenerate" reaches the run; a list screen reads each
 * document's newest job in one query, scoped to the organization.
 * BL-STAB-15 part 2b — the charter draft and the pipeline brief: the
 * brief is the organization's own (keyed by its id; another
 * organization's id is refused), and both run for the starter.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJobs, solicitationReviews, solicitations } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const background: (() => Promise<unknown>)[] = [];
vi.mock("@/lib/background", () => ({
  runInBackground: (_label: string, work: () => Promise<unknown>) => void background.push(work),
  backgroundIsDurable: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const review = vi.fn();
const questions = vi.fn();
vi.mock("@/lib/solicitation-review-run", () => ({
  runSolicitationReview: (...a: unknown[]) => review(...a),
  runQuestionGenerator: (...a: unknown[]) => questions(...a),
}));
const brief = vi.fn();
const pipeline = vi.fn();
vi.mock("@/lib/briefs", () => ({ generatePursuitBrief: (...a: unknown[]) => brief(...a), generatePipelineBrief: (...a: unknown[]) => pipeline(...a) }));
const charter = vi.fn();
vi.mock("@/lib/plan-charter-draft", () => ({ draftCharter: (...a: unknown[]) => charter(...a) }));
const suggest = vi.fn();
vi.mock("@/lib/capability-matrix-build", async (orig) => ({
  ...(await orig<typeof import("@/lib/capability-matrix-build")>()),
  suggestCapabilityAnswers: (...a: unknown[]) => suggest(...a),
}));

import { loadResourceJobs, startAiJob } from "@/lib/ai-jobs";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

describe("BL-STAB-15 part 2a — Evaluate's AI buttons in the background", () => {
  let fx: TwoTenantFixture;
  let docId: string;
  const actorA = () => ({ userId: fx.orgA.userId, email: "a@example.test" });
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-eval");
    background.length = 0;
    review.mockReset().mockImplementation(async () => ({ ok: true, reviewId: "r", stubbed: false, model: "t", requirementCount: 12 }));
    questions.mockReset().mockImplementation(async () => ({ ok: true, questionSetId: "q", questionCount: 4, stubbed: false }));
    brief.mockReset().mockImplementation(async () => ({ ok: true, reused: false, brief: { recommendation: "pursue" } }));
    pipeline.mockReset().mockImplementation(async () => ({ ok: true, reused: true, brief: {} }));
    charter.mockReset().mockImplementation(async () => ({ ok: true, dropped: 1, sources: 4 }));
    suggest.mockReset().mockImplementation(async () => ({ ok: true, suggested: 2, fromMatrix: 2, fromPrior: 0, fromAi: 0, aiSkipped: null }));
    const [doc] = await db
      .insert(solicitations)
      .values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, title: "RFP", parseStatus: "parsed", rawText: "The contractor shall." })
      .returning({ id: solicitations.id });
    docId = doc!.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("runs the document review as a job, for the person who started it", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "solicitation_review", resourceId: docId });
    if (!started.ok) throw new Error(started.error);
    expect(review).not.toHaveBeenCalled();
    await drain();
    expect(review).toHaveBeenCalledWith({ organizationId: fx.orgA.organizationId, actor: { id: fx.orgA.userId, email: expect.any(String) } }, docId);
    const row = await jobRow(started.job.id);
    expect(row).toMatchObject({ status: "done", result: { message: "12 requirements reviewed.", href: `/solicitations/${docId}` } });
  });

  it("says at the click what the run would refuse, and queues nothing", async () => {
    await db.update(solicitations).set({ parseStatus: "parsing" }).where(eq(solicitations.id, docId));
    const notParsed = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "solicitation_review", resourceId: docId });
    expect(notParsed).toMatchObject({ ok: false, error: expect.stringMatching(/still being parsed/) });

    const noReview = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "solicitation_questions", resourceId: docId });
    expect(noReview).toEqual({ ok: false, error: "Run the document review first — the question generator builds on top of it." });
    expect(background).toHaveLength(0);
  });

  it("runs the questionnaire once the review is complete", async () => {
    await db.insert(solicitationReviews).values({ organizationId: fx.orgA.organizationId, solicitationId: docId, status: "complete" });
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "solicitation_questions", resourceId: docId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(questions).toHaveBeenCalledTimes(1);
    expect((await jobRow(started.job.id)).result.message).toBe("4 questions for the agency.");
  });

  it("refuses another tenant's solicitation and never shows it A's jobs", async () => {
    const res = await startAiJob({ organizationId: fx.orgB.organizationId, actor: { userId: fx.orgB.userId }, kind: "solicitation_review", resourceId: docId });
    expect(res).toEqual({ ok: false, error: "Solicitation not found." });

    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "solicitation_review", resourceId: docId });
    if (!started.ok) throw new Error(started.error);
    const mine = await loadResourceJobs({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "solicitation_review", resourceIds: [docId] });
    expect(mine[docId]).toMatchObject({ id: started.job.id, open: true, mine: true });
    expect(await loadResourceJobs({ organizationId: fx.orgB.organizationId, userId: fx.orgB.userId, kind: "solicitation_review", resourceIds: [docId] })).toEqual({});
    expect(await loadResourceJobs({ organizationId: fx.orgA.organizationId, userId: fx.orgA.userId, kind: "solicitation_questions", resourceIds: [docId] })).toEqual({});
  });

  it("passes the brief's regenerate to the run and says the call", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "opportunity_brief", resourceId: fx.orgA.opportunityId, options: { force: true } });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(brief).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, force: true }));
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("done");
    expect(row.result.message).toMatch(/^The call: /);
  });

  it("runs Suggest answers as a job and leaves its summary; a refusal is final", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "capability_suggest", resourceId: fx.orgA.opportunityId });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect((await jobRow(started.job.id)).result.message).toMatch(/^2 answers suggested \(2 from the solicitation's matrix\)/);

    suggest.mockImplementation(async () => ({ ok: false, error: "Build the capability matrix first." }));
    const again = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "capability_suggest", resourceId: fx.orgA.opportunityId });
    if (!again.ok) throw new Error(again.error);
    await drain();
    expect(suggest).toHaveBeenCalledTimes(2); // not retried: the refusal is not a failure to run
    expect(await jobRow(again.job.id)).toMatchObject({ status: "failed", error: "Build the capability matrix first." });
  });

  it("drafts the charter as a job and says what was left out", async () => {
    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "charter_draft", resourceId: fx.orgA.opportunityId });
    if (!started.ok) throw new Error(started.error);
    expect(charter).not.toHaveBeenCalled();
    await drain();
    expect(charter).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId }));
    expect((await jobRow(started.job.id)).result).toMatchObject({
      message: "1 claim did not rest on the records and was left out. Read it, edit it and sign it.",
      href: `/opportunities/${fx.orgA.opportunityId}/plan`,
    });
  });

  it("the pipeline brief is the organization's own: another organization's id is refused", async () => {
    const other = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "pipeline_brief", resourceId: fx.orgB.organizationId });
    expect(other).toEqual({ ok: false, error: "Not found." });

    const started = await startAiJob({ organizationId: fx.orgA.organizationId, actor: actorA(), kind: "pipeline_brief", resourceId: fx.orgA.organizationId, options: { force: true } });
    if (!started.ok) throw new Error(started.error);
    await drain();
    expect(pipeline).toHaveBeenCalledWith(expect.objectContaining({ organizationId: fx.orgA.organizationId, force: true }));
    expect((await jobRow(started.job.id)).result).toMatchObject({ message: "Nothing has changed since today's brief; it is the one shown.", href: "/intelligence" });
  });
});
