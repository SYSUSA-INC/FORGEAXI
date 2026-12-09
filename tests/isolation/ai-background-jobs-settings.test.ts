/**
 * BL-STAB-15 part 5c — Settings' and admin's long buttons.
 *
 * "Build the model" (Settings → Company model) and "Run eval" (Settings →
 * AI Engine) run as background jobs. Two tenants. Asserts: a click queues
 * the job and returns before the AI runs; a second click joins it; the
 * job writes the same draft and audit entry as the button did, for the
 * session's organization only; the hourly build limit still refuses at
 * the click; the eval reserves two requests a case and gives back what
 * it did not use; a bad model id is refused at once.
 *
 * The gold set's "Draft annotations" and "Run accuracy check" and Admin →
 * Jobs "Run due jobs now" are plain requests: the screens call their
 * routes, not the server actions, and the routes call the same gated
 * functions.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, backgroundJobs, organizationModels } from "@/db/schema";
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

const work = vi.hoisted(() => ({ complete: vi.fn(), golden: vi.fn(), reserve: vi.fn(), refund: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/ai", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai")>()),
  completeStructuredForTenant: (...a: unknown[]) => work.complete(...a),
}));
vi.mock("@/lib/golden-eval", async (orig) => ({
  ...(await orig<typeof import("@/lib/golden-eval")>()),
  runGoldenEval: (...a: unknown[]) => work.golden(...a),
}));
vi.mock("@/lib/subscription-gates", async (orig) => ({
  ...(await orig<typeof import("@/lib/subscription-gates")>()),
  ensureFeature: async () => undefined,
  enforceQuota: async (...a: unknown[]) => work.reserve(...a),
  refundQuota: async (...a: unknown[]) => work.refund(...a),
}));
vi.mock("@/lib/rate-limit", async (orig) => ({
  ...(await orig<typeof import("@/lib/rate-limit")>()),
  enforceRateLimit: (...a: unknown[]) => work.limit(...a),
}));

// Loaded here, after the mocks: imported first by the job runner, it would get the real work.
import "@/lib/ai-jobs-settings";
import { startCompanyModelBuildAction } from "@/app/(app)/settings/company-model/actions";
import { startGoldenEvalAction } from "@/app/(app)/settings/ai-engine/actions";

async function drain() {
  while (background.length > 0) await background.shift()!();
}

const MODEL_BODY = {
  summary: "We run federal help desks.",
  capabilities: [{ name: "Help desk", description: "Tier 1-3 support for the Navy.", strength: "claimed", evidence: [] }],
  naicsWork: [],
  customers: [],
  differentiators: [],
  gaps: [],
  partners: [],
  keywords: ["help desk"],
};

describe("BL-STAB-15 part 5c — Settings in the background", () => {
  let fx: TwoTenantFixture;
  const jobRow = async (id: string) => (await db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)))[0]!;
  const audits = async (organizationId: string, action: string) =>
    db.select({ metadata: auditLogs.metadata }).from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, action)));

  beforeEach(async () => {
    fx = await createTwoTenants("ai-bg-settings");
    background.length = 0;
    session.user.id = fx.orgA.userId;
    session.user.organizationId = fx.orgA.organizationId;
    work.complete.mockReset().mockResolvedValue({ stubbed: false, data: MODEL_BODY, model: "m-1", viaTool: true });
    work.golden.mockReset().mockResolvedValue({ ok: true, run: { id: "00000000-0000-4000-8000-0000000000ee", caseCount: 2, meanScore: 0.5, stubbed: false }, judged: 2 });
    work.reserve.mockReset().mockResolvedValue({ used: 1, limit: 100 });
    work.refund.mockReset().mockResolvedValue(undefined);
    work.limit.mockReset().mockResolvedValue({ ok: true });
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  it("queues Build the model, returns before the AI runs, then drafts and audits it as a job", async () => {
    const started = await startCompanyModelBuildAction();
    if (!started.ok) throw new Error(started.error);
    expect(started.job).toMatchObject({ kind: "company_model_build", resourceId: fx.orgA.organizationId, open: true, mine: true });
    expect(work.complete).not.toHaveBeenCalled();

    const again = await startCompanyModelBuildAction();
    expect(again).toMatchObject({ ok: true, reused: true });
    // Joining the running build does not count against the hourly limit.
    expect(work.limit).toHaveBeenCalledTimes(1);

    await drain();
    expect(work.complete).toHaveBeenCalledTimes(1);
    expect(work.complete.mock.calls[0]![0]).toMatchObject({ organizationId: fx.orgA.organizationId, feature: "company_model" });
    expect(work.reserve).toHaveBeenCalledTimes(1);
    expect(work.refund).not.toHaveBeenCalled();

    const row = await jobRow(started.job.id);
    expect(row.status).toBe("done");
    // The fixture company has no evidence yet: the registration alone.
    expect(row.result).toMatchObject({ message: expect.stringContaining("Drafted from the registration alone"), href: "/settings/company-model" });
    const [model] = await db.select().from(organizationModels).where(eq(organizationModels.organizationId, fx.orgA.organizationId));
    expect(model?.draft?.summary).toBe("We run federal help desks.");
    expect(model?.draftModel).toBe("m-1");
    expect(await audits(fx.orgA.organizationId, "organization.model.build")).toEqual([{ metadata: expect.objectContaining({ capabilities: 1, model: "m-1", jobId: started.job.id }) }]);
    // Nothing reached the other tenant.
    expect(await db.select().from(organizationModels).where(eq(organizationModels.organizationId, fx.orgB.organizationId))).toEqual([]);
    expect(await audits(fx.orgB.organizationId, "organization.model.build")).toEqual([]);
  });

  it("refuses a build over the hourly limit at the click, and fails a stub-mode build with its request given back", async () => {
    work.limit.mockResolvedValueOnce({ ok: false, retryAfter: 600 });
    expect(await startCompanyModelBuildAction()).toEqual({ ok: false, error: "Model-building limit reached (5/hour). Retry in 10 min." });
    expect(await db.select().from(backgroundJobs).where(eq(backgroundJobs.organizationId, fx.orgA.organizationId))).toEqual([]);

    work.complete.mockResolvedValue({ stubbed: true, data: null, model: "stub" });
    const started = await startCompanyModelBuildAction();
    if (!started.ok) throw new Error(started.error);
    await drain();
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("failed");
    expect(row.error).toContain("stub mode");
    expect(work.refund).toHaveBeenCalledTimes(work.reserve.mock.calls.length);
  });

  it("runs the eval as a job: two requests reserved a case, unused ones given back", async () => {
    expect(await startGoldenEvalAction("not a model!")).toEqual({ ok: false, error: "That is not a model id." });

    const started = await startGoldenEvalAction("claude-test-1");
    if (!started.ok) throw new Error(started.error);
    expect(started.job).toMatchObject({ kind: "golden_eval", resourceId: fx.orgA.organizationId, open: true });
    expect(work.golden).not.toHaveBeenCalled();
    expect(await startGoldenEvalAction("")).toMatchObject({ ok: true, reused: true });

    await drain();
    expect(work.golden).toHaveBeenCalledTimes(1);
    expect(work.golden.mock.calls[0]![0]).toMatchObject({ organizationId: fx.orgA.organizationId, maxCases: 3, model: "claude-test-1", actor: { userId: fx.orgA.userId } });
    // Three cases reserve six; two drafts and two judgements were used.
    expect(work.reserve).toHaveBeenCalledTimes(6);
    expect(work.refund).toHaveBeenCalledTimes(2);
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("done");
    expect(row.result).toMatchObject({ message: "Run recorded: 2 cases, mean 50%.", href: "/settings/ai-engine" });
  });

  it("gives every reservation back when the eval cannot run", async () => {
    work.golden.mockResolvedValue({ ok: false, error: "No won proposals with drafted sections yet — the golden set is empty." });
    const started = await startGoldenEvalAction();
    if (!started.ok) throw new Error(started.error);
    await drain();
    const row = await jobRow(started.job.id);
    expect(row.status).toBe("failed");
    expect(row.error).toContain("golden set is empty");
    expect(work.refund).toHaveBeenCalledTimes(6);
  });
});

describe("BL-STAB-15 part 5c — admin tools as plain requests", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const cases = [
    { screen: "src/app/(app)/admin/gold-set/[id]/AiDraftPanel.tsx", action: "draftGoldAnnotationsAction", route: "src/app/api/admin/gold-set/[id]/draft/route.ts", url: "/api/admin/gold-set/" },
    { screen: "src/app/(app)/admin/gold-set/AccuracyPanel.tsx", action: "runExtractionEvalAction", route: "src/app/api/admin/gold-set/accuracy/route.ts", url: "/api/admin/gold-set/accuracy" },
    { screen: "src/app/(app)/admin/jobs/RunJobsNowButton.tsx", action: "runJobsNowAction", route: "src/app/api/admin/jobs/run/route.ts", url: "/api/admin/jobs/run" },
  ];

  it.each(cases)("$screen asks its route, not the server action", ({ screen, action, route, url }) => {
    const src = read(screen);
    expect(src).not.toContain(action);
    expect(src).toContain("requestAnswer");
    expect(src).toContain(url);
    expect(existsSync(join(process.cwd(), route))).toBe(true);
    const handler = read(route);
    expect(handler).toContain(action);
    expect(handler).toContain("plainAnswer");
  });

  it("the Settings buttons start jobs, not the old long actions", () => {
    expect(read("src/app/(app)/settings/company-model/CompanyModelPanel.tsx")).toContain("startCompanyModelBuildAction");
    expect(read("src/app/(app)/settings/ai-engine/GoldenEvalPanel.tsx")).toContain("startGoldenEvalAction");
    expect(read("src/app/(app)/settings/company-model/actions.ts")).not.toContain("completeStructuredForTenant");
    expect(read("src/app/(app)/settings/ai-engine/actions.ts")).not.toContain("runGoldenEval(");
  });
});
