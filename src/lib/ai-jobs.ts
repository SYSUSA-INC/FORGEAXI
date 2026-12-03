/**
 * BL-STAB-15 part 1 — AI work a person starts runs as a background job
 * (`docs/design/BL-STAB-15_BACKGROUND_AI.md`, approved by the owner on
 * 2026-12-03).
 *
 * A click checks the person's access and the AI limits (a refusal still
 * shows at once), writes a `background_job` row and starts it after the
 * response with `runInBackground`; the click returns in well under a
 * second and the page is free. A second click on the same record joins
 * the open job (one open job per record and kind). A run that fails is
 * run once more at once (decision B); one that dies with its instance is
 * re-queued by the jobs cron after six minutes. When a job settles the
 * person who started it gets an inbox notification (decision A) and the
 * ribbon reads it from `listMyAiJobs`. Every read and write is scoped by
 * the job's organization.
 */
import "server-only";

import { revalidatePath } from "next/cache";
import { and, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { backgroundJobs, notifications, opportunities, users, type BackgroundJob } from "@/db/schema";
import { getAIProviderStatus, refuseIfOverCap, runAsAiUser } from "@/lib/ai";
import type { AiFeature } from "@/lib/ai-features";
import {
  AI_JOB_KINDS,
  AI_JOB_MAX_ATTEMPTS,
  AI_JOB_RIBBON_WINDOW_MS,
  aiJobFailureReason,
  aiJobHref,
  aiJobSettledText,
  capabilityBuildSummary,
  type AiJobKind,
  type AiJobView,
  type StartAiJobResult,
} from "@/lib/ai-jobs-policy";

export type { StartAiJobResult };
import { recordAudit } from "@/lib/audit-log";
import { runInBackground } from "@/lib/background";
import { buildCapabilityQuestions } from "@/lib/capability-matrix-build";
import { enqueueJob, executeJob, JobPermanentError } from "@/lib/jobs";
import { log } from "@/lib/log";
import { runAnalysis } from "@/lib/opportunity-analysis";
import {
  ensureFeature,
  FeatureGateError,
  getCurrentTier,
  getCurrentUsage,
  QuotaExceededError,
} from "@/lib/subscription-gates";

const FEATURE: Record<AiJobKind, AiFeature> = {
  opportunity_analysis: "analysis_report",
  capability_matrix_build: "capability_questions",
};

/**
 * The checks a click makes before it queues anything, so a refusal
 * shows at once in the same words as before: the plan, an ended trial,
 * the company's token cap, the admin's caps per person and per feature,
 * and the monthly request allowance. Reserves nothing; the job's own
 * call reserves and refunds as it always has. Stub mode spends nothing.
 */
export async function aiPrecheck(input: { organizationId: string; userId: string; feature: AiFeature }): Promise<string | null> {
  const { organizationId } = input;
  if (getAIProviderStatus().active.name === "stub") return null;
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    const tier = await getCurrentTier(organizationId);
    await refuseIfOverCap(organizationId, tier, async () => undefined, { feature: input.feature, userId: input.userId });
    const limit = tier?.effectiveQuotas.aiRequestsPerMonth ?? 0;
    if (tier && limit > 0) {
      const used = await getCurrentUsage(organizationId, "aiRequestsPerMonth");
      if (used >= limit) throw new QuotaExceededError("aiRequestsPerMonth", limit, used, tier.tierName);
    }
    return null;
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return err.message;
    throw err;
  }
}

/** Start (or join) the AI job for this opportunity. Returns at once. */
export async function startAiJob(input: {
  organizationId: string;
  actor: { userId: string; email?: string | null };
  kind: AiJobKind;
  opportunityId: string;
}): Promise<StartAiJobResult> {
  const { organizationId, actor, kind } = input;
  const [opp] = await db
    .select({ id: opportunities.id, title: opportunities.title })
    .from(opportunities)
    .where(and(eq(opportunities.id, input.opportunityId), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) return { ok: false, error: "Opportunity not found." };

  const open = await loadResourceJob({ organizationId, userId: actor.userId, kind, resourceId: opp.id });
  if (open?.open) return { ok: true, job: open, reused: true };

  const refused = await aiPrecheck({ organizationId, userId: actor.userId, feature: FEATURE[kind] });
  if (refused) return { ok: false, error: refused };

  const { job, reused } = await enqueueJob({
    organizationId,
    kind,
    resourceId: opp.id,
    payload: { subject: opp.title },
    requestedByUserId: actor.userId,
    maxAttempts: AI_JOB_MAX_ATTEMPTS,
  });
  if (!reused) {
    await recordAudit({
      organizationId,
      actor,
      action: "ai_job.started",
      resourceType: "opportunity",
      resourceId: opp.id,
      metadata: { jobId: job.id, kind },
    });
    runInBackground(`[ai-jobs:${kind}]`, () => runAiJobNow(job.id, organizationId));
  }
  const view = await loadResourceJob({ organizationId, userId: actor.userId, kind, resourceId: opp.id });
  return { ok: true, job: view!, reused };
}

/** Run a queued AI job; a failed first run is run once more at once (decision B). */
export async function runAiJobNow(jobId: string, organizationId: string): Promise<void> {
  const first = await executeJob(jobId, organizationId, { viaCron: false });
  if (first.ran && !first.ok && first.retryScheduled) {
    await executeJob(jobId, organizationId, { viaCron: false });
  }
}

// ── handlers ──────────────────────────────────────────────────────────

async function jobActor(job: BackgroundJob): Promise<{ userId: string; email: string | null }> {
  if (!job.requestedByUserId) throw new JobPermanentError("The person who started this is no longer a user.");
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, job.requestedByUserId)).limit(1);
  if (!u) throw new JobPermanentError("The person who started this is no longer a user.");
  return { userId: job.requestedByUserId, email: u.email };
}

/** Pages are rendered per request; this only drops any cached copy. Outside a request it is a no-op. */
function revalidate(paths: string[]): void {
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Not in a request (the jobs cron after a restart): nothing is cached to drop.
    }
  }
}

/** A refusal is final; anything thrown is retried once. */
function asJobError(err: unknown): never {
  if (err instanceof QuotaExceededError || err instanceof FeatureGateError) throw new JobPermanentError(err.message);
  throw err;
}

export async function handleOpportunityAnalysis(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const opportunityId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => runAnalysis({ organizationId: job.organizationId, opportunityId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/opportunities/${opportunityId}`, `/opportunities/${opportunityId}/analysis`, "/pipeline/evaluate", "/pipeline/decide"]);
  return { message: `Analysis Report v${res.version}, with the PWin and the call.`, href: aiJobHref("opportunity_analysis", opportunityId) };
}

export async function handleCapabilityMatrixBuild(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const opportunityId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => buildCapabilityQuestions({ organizationId: job.organizationId, opportunityId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/opportunities/${opportunityId}/capability`, `/opportunities/${opportunityId}/evaluation`, "/pipeline/evaluate", "/pipeline/decide"]);
  return { message: capabilityBuildSummary(res), href: aiJobHref("capability_matrix_build", opportunityId) };
}

// ── what the person sees ──────────────────────────────────────────────

type JobRow = Pick<BackgroundJob, "id" | "kind" | "resourceId" | "status" | "payload" | "result" | "error" | "requestedByUserId" | "createdAt" | "finishedAt" | "seenAt">;

const JOB_COLUMNS = {
  id: backgroundJobs.id,
  kind: backgroundJobs.kind,
  resourceId: backgroundJobs.resourceId,
  status: backgroundJobs.status,
  payload: backgroundJobs.payload,
  result: backgroundJobs.result,
  error: backgroundJobs.error,
  requestedByUserId: backgroundJobs.requestedByUserId,
  createdAt: backgroundJobs.createdAt,
  finishedAt: backgroundJobs.finishedAt,
  seenAt: backgroundJobs.seenAt,
  starterName: users.name,
  starterEmail: users.email,
};

function toView(row: JobRow & { starterName: string | null; starterEmail: string | null }, userId: string): AiJobView {
  const kind = row.kind as AiJobKind;
  const subject = typeof row.payload?.subject === "string" ? row.payload.subject : "";
  const settled = row.status === "done" || row.status === "failed";
  const text = settled ? aiJobSettledText({ kind, status: row.status as "done" | "failed", subject, message: row.result?.message ?? "", error: row.error }) : null;
  return {
    id: row.id,
    kind,
    resourceId: row.resourceId,
    status: row.status,
    open: !settled,
    startedByName: row.starterName || row.starterEmail || "a colleague",
    mine: row.requestedByUserId === userId,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    message: text ? (row.status === "done" ? (row.result?.message ? `${text.subject} — ${row.result.message}` : `${text.subject}.`) : `${text.subject}: ${aiJobFailureReason(row.error)}`) : "",
    href: row.result?.href || aiJobHref(kind, row.resourceId),
    seen: !!row.seenAt,
  };
}

/** The newest job of this kind on the record, whoever started it (decision C). */
export async function loadResourceJob(input: { organizationId: string; userId: string; kind: AiJobKind; resourceId: string }): Promise<AiJobView | null> {
  const [row] = await db
    .select(JOB_COLUMNS)
    .from(backgroundJobs)
    .leftJoin(users, eq(users.id, backgroundJobs.requestedByUserId))
    .where(and(eq(backgroundJobs.organizationId, input.organizationId), eq(backgroundJobs.kind, input.kind), eq(backgroundJobs.resourceId, input.resourceId)))
    .orderBy(desc(backgroundJobs.createdAt))
    .limit(1);
  return row ? toView(row, input.userId) : null;
}

/** The ribbon: this person's open AI jobs, and those settled in the last day they have not seen. */
export async function listMyAiJobs(input: { organizationId: string; userId: string; now?: Date }): Promise<AiJobView[]> {
  const since = new Date((input.now ?? new Date()).getTime() - AI_JOB_RIBBON_WINDOW_MS);
  const rows = await db
    .select(JOB_COLUMNS)
    .from(backgroundJobs)
    .leftJoin(users, eq(users.id, backgroundJobs.requestedByUserId))
    .where(
      and(
        eq(backgroundJobs.organizationId, input.organizationId),
        eq(backgroundJobs.requestedByUserId, input.userId),
        inArray(backgroundJobs.kind, [...AI_JOB_KINDS]),
        gte(backgroundJobs.createdAt, since),
        or(inArray(backgroundJobs.status, ["queued", "running"]), isNull(backgroundJobs.seenAt)),
      ),
    )
    .orderBy(desc(backgroundJobs.createdAt))
    .limit(20);
  return rows.map((r) => toView(r, input.userId));
}

/** The ribbon was dismissed or followed: only the starter's own settled jobs. */
export async function markAiJobsSeen(input: { organizationId: string; userId: string; ids: string[] }): Promise<number> {
  const ids = input.ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 20);
  if (ids.length === 0) return 0;
  const done = await db
    .update(backgroundJobs)
    .set({ seenAt: new Date() })
    .where(
      and(
        eq(backgroundJobs.organizationId, input.organizationId),
        eq(backgroundJobs.requestedByUserId, input.userId),
        inArray(backgroundJobs.id, ids),
        inArray(backgroundJobs.status, ["done", "failed"]),
        isNull(backgroundJobs.seenAt),
      ),
    )
    .returning({ id: backgroundJobs.id });
  return done.length;
}

/** Decision A — an inbox notification to the person who started it, when it settles. */
export async function notifyAiJobSettled(jobId: string, organizationId: string): Promise<void> {
  const [row] = await db
    .select(JOB_COLUMNS)
    .from(backgroundJobs)
    .leftJoin(users, eq(users.id, backgroundJobs.requestedByUserId))
    .where(and(eq(backgroundJobs.id, jobId), eq(backgroundJobs.organizationId, organizationId)))
    .limit(1);
  if (!row?.requestedByUserId || (row.status !== "done" && row.status !== "failed")) return;
  const kind = row.kind as AiJobKind;
  const subject = typeof row.payload?.subject === "string" ? row.payload.subject : "";
  const text = aiJobSettledText({ kind, status: row.status, subject, message: row.result?.message ?? "", error: row.error });
  await db.insert(notifications).values({
    organizationId,
    recipientUserId: row.requestedByUserId,
    kind: "ai_job_finished",
    subject: text.subject.slice(0, 200),
    body: text.body.slice(0, 2000),
    linkPath: row.result?.href || aiJobHref(kind, row.resourceId),
  });
  log.info("[ai-jobs]", "settled", { jobId, organizationId, kind, status: row.status });
}
