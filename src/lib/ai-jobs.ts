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
import { backgroundJobs, inboundEmails, knowledgeArtifacts, notifications, opportunities, organizationPortals, organizations, proposalReviews, proposals, solicitationReviews, solicitations, users, type BackgroundJob } from "@/db/schema";
import { getAIProviderStatus, refuseIfOverCap, runAsAiUser } from "@/lib/ai";
import type { AiFeature } from "@/lib/ai-features";
import {
  AI_JOB_KINDS,
  AI_JOB_MAX_ATTEMPTS,
  AI_JOB_RIBBON_WINDOW_MS,
  aiJobFailureReason,
  aiJobHref,
  aiJobResource,
  aiJobSettledText,
  capabilityBuildSummary,
  capabilitySuggestSummary,
  type AiJobKind,
  type AiJobView,
  type StartAiJobResult,
} from "@/lib/ai-jobs-policy";

export type { StartAiJobResult };
import { recordAudit } from "@/lib/audit-log";
import { runInBackground } from "@/lib/background";
import { RECOMMENDATION_LABELS } from "@/lib/brief-logic";
import { generatePipelineBrief, generatePursuitBrief } from "@/lib/briefs";
import { buildCapabilityQuestions, suggestCapabilityAnswers } from "@/lib/capability-matrix-build";
import { enqueueJob, executeJob, JobPermanentError } from "@/lib/jobs";
import { log } from "@/lib/log";
import { runAnalysis } from "@/lib/opportunity-analysis";
import { draftCharter } from "@/lib/plan-charter-draft";
import { runQuestionGenerator, runSolicitationReview } from "@/lib/solicitation-review-run";
import {
  ensureFeature,
  FeatureGateError,
  getCurrentTier,
  getCurrentUsage,
  QuotaExceededError,
} from "@/lib/subscription-gates";

/** The AI feature a click is checked against; null where the button never checked the plan (Brain mining). */
const FEATURE: Record<AiJobKind, AiFeature | null> = {
  opportunity_analysis: "analysis_report",
  capability_matrix_build: "capability_questions",
  opportunity_brief: "opportunity_brief",
  capability_suggest: "capability_suggestions",
  solicitation_review: "solicitation_review",
  solicitation_questions: "question_generator",
  charter_draft: "plan_charter_draft",
  pipeline_brief: "pipeline_brief",
  proposal_outline: "proposal_bootstrap",
  proposal_scan: "proposal_scan",
  proposal_mine: null,
  review_summary: "review_summary",
  // Exports call no AI: nothing to check against the plan at the click.
  proposal_pdf: null,
  proposal_docx: null,
  proposal_crosswalk: null,
  proposal_protest: "protest_viability",
  proposal_winner: "winner_analysis",
  proposal_lessons: "lessons_extract",
  proposal_preflight: "compliance_preflight",
  // A search still runs, without its AI review, when the AI is out: no check at the click.
  scout_run: null,
  inbound_email_read: "inbound_bids",
  solicitation_read: "solicitation_extract",
  knowledge_extraction: "knowledge_extract",
  // Embeddings are not checked against the plan at the click, as before.
  knowledge_embed: null,
  knowledge_reclassify: "knowledge_classify",
  knowledge_embed_entries: null,
  knowledge_embed_artifacts: null,
  // Approvals embed each entry; never checked against the plan at the click.
  knowledge_approve_all: null,
  company_model_build: "company_model",
  // The eval drafts sections: checked as the drafter is.
  golden_eval: "section_draft",
  // A sign-in calls no AI; the read's AI (part 2b) is checked by its own start.
  portal_read: null,
  qa_suggest: "qa_suggest",
};

/** The record the job acts on, in this organization: its title, or why it cannot start. */
async function loadSubject(
  organizationId: string,
  kind: AiJobKind,
  resourceId: string,
): Promise<{ id: string; title: string; parentId?: string } | { error: string }> {
  if (aiJobResource(kind) === "proposal") {
    const [p] = await db
      .select({ id: proposals.id, title: proposals.title })
      .from(proposals)
      .where(and(eq(proposals.id, resourceId), eq(proposals.organizationId, organizationId)))
      .limit(1);
    return p ?? { error: "Proposal not found." };
  }
  if (aiJobResource(kind) === "proposal_review") {
    // A review belongs to the organization through its proposal.
    const [r] = await db
      .select({ id: proposalReviews.id, proposalId: proposals.id, title: proposals.title })
      .from(proposalReviews)
      .innerJoin(proposals, eq(proposals.id, proposalReviews.proposalId))
      .where(and(eq(proposalReviews.organizationId, organizationId), eq(proposalReviews.id, resourceId), eq(proposals.organizationId, organizationId)))
      .limit(1);
    return r ? { id: r.id, title: r.title, parentId: r.proposalId } : { error: "Review not found." };
  }
  if (aiJobResource(kind) === "organization") {
    // The organization's own work (the pipeline brief): only its own id.
    if (resourceId !== organizationId) return { error: "Not found." };
    const [org] = await db.select({ id: organizations.id, name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
    return org ? { id: org.id, title: "" } : { error: "Not found." };
  }
  if (aiJobResource(kind) === "organization_portal") {
    // A live portal of this company only.
    const [portal] = await db
      .select({ id: organizationPortals.id, name: organizationPortals.name })
      .from(organizationPortals)
      .where(and(eq(organizationPortals.id, resourceId), eq(organizationPortals.organizationId, organizationId), isNull(organizationPortals.removedAt)))
      .limit(1);
    return portal ? { id: portal.id, title: portal.name } : { error: "That portal was not found." };
  }
  if (aiJobResource(kind) === "inbound_email") {
    // A reply to a submission is read on its opportunity's Deliver tab, never for bids.
    const [email] = await db
      .select({ id: inboundEmails.id, subject: inboundEmails.subject, kind: inboundEmails.kind })
      .from(inboundEmails)
      .where(and(eq(inboundEmails.id, resourceId), eq(inboundEmails.organizationId, organizationId)))
      .limit(1);
    return email && email.kind !== "proposal_reply" ? { id: email.id, title: email.subject || "(no subject)" } : { error: "Email not found." };
  }
  if (aiJobResource(kind) === "knowledge_artifact") {
    const [a] = await db
      .select({ id: knowledgeArtifacts.id, title: knowledgeArtifacts.title, fileName: knowledgeArtifacts.fileName, status: knowledgeArtifacts.status })
      .from(knowledgeArtifacts)
      .where(and(eq(knowledgeArtifacts.id, resourceId), eq(knowledgeArtifacts.organizationId, organizationId)))
      .limit(1);
    if (!a) return { error: "File not found." };
    // What the run would refuse, said at the click.
    if (kind !== "knowledge_approve_all" && a.status !== "indexed") return { error: "The file's text is not ready yet. Try again when it shows Indexed." };
    return { id: a.id, title: a.title || a.fileName };
  }
  if (aiJobResource(kind) === "opportunity") {
    const [opp] = await db
      .select({ id: opportunities.id, title: opportunities.title })
      .from(opportunities)
      .where(and(eq(opportunities.id, resourceId), eq(opportunities.organizationId, organizationId)))
      .limit(1);
    return opp ?? { error: "Opportunity not found." };
  }
  const [doc] = await db
    .select({
      id: solicitations.id,
      title: solicitations.title,
      parseStatus: solicitations.parseStatus,
      rawText: solicitations.rawText,
      opportunityId: solicitations.opportunityId,
      parentSolicitationId: solicitations.parentSolicitationId,
    })
    .from(solicitations)
    .where(and(eq(solicitations.id, resourceId), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (!doc) return { error: "Solicitation not found." };
  // BL-CREATE-UPLOAD part 2 — Create reads only a document not yet on an opportunity.
  if (kind === "solicitation_read") {
    if (doc.opportunityId) return { error: "This document is already on an opportunity. Open it from there." };
    if (doc.parentSolicitationId) return { error: "This is an amendment; it is read with its solicitation." };
    if (doc.parseStatus === "parsing") return { error: "This document is being read already. It shows Ready to review when it is done." };
  }
  // What the run would refuse, said at the click rather than in the ribbon.
  if (kind === "solicitation_review" && (doc.parseStatus !== "parsed" || !doc.rawText.trim())) {
    return {
      error:
        doc.parseStatus === "failed"
          ? "The document's parse failed, and the review builds on it. Fix the parse (Re-parse) first."
          : "The document is still being parsed. The review builds on the parsed requirements; try again when the parse finishes.",
    };
  }
  if (kind === "solicitation_questions") {
    const [review] = await db
      .select({ status: solicitationReviews.status })
      .from(solicitationReviews)
      .where(and(eq(solicitationReviews.solicitationId, doc.id), eq(solicitationReviews.organizationId, organizationId)))
      .limit(1);
    if (review?.status !== "complete") return { error: "Run the document review first — the question generator builds on top of it." };
  }
  return { id: doc.id, title: doc.title };
}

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

/** Start (or join) the AI job for this record. Returns at once. */
export async function startAiJob(input: {
  organizationId: string;
  actor: { userId: string; email?: string | null };
  kind: AiJobKind;
  resourceId: string;
  /** Anything else the run needs (a brief's "regenerate"); never AI text. */
  options?: Record<string, string | number | boolean>;
}): Promise<StartAiJobResult> {
  const { organizationId, actor, kind } = input;
  const found = await loadSubject(organizationId, kind, input.resourceId);
  if ("error" in found) return { ok: false, error: found.error };
  const opp = found;

  const open = await loadResourceJob({ organizationId, userId: actor.userId, kind, resourceId: opp.id });
  if (open?.open) return { ok: true, job: open, reused: true };

  const feature = FEATURE[kind];
  const refused = feature ? await aiPrecheck({ organizationId, userId: actor.userId, feature }) : null;
  if (refused) return { ok: false, error: refused };

  const { job, reused } = await enqueueJob({
    organizationId,
    kind,
    resourceId: opp.id,
    payload: { ...input.options, subject: opp.title, ...(opp.parentId ? { parentId: opp.parentId } : {}) },
    requestedByUserId: actor.userId,
    // A portal's sign-in is never retried (design §8): one run only.
    maxAttempts: kind === "portal_read" ? 1 : AI_JOB_MAX_ATTEMPTS,
  });
  if (!reused) {
    await recordAudit({
      organizationId,
      actor,
      action: "ai_job.started",
      resourceType: aiJobResource(kind),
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

export async function jobActor(job: BackgroundJob): Promise<{ userId: string; email: string | null }> {
  if (!job.requestedByUserId) throw new JobPermanentError("The person who started this is no longer a user.");
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, job.requestedByUserId)).limit(1);
  if (!u) throw new JobPermanentError("The person who started this is no longer a user.");
  return { userId: job.requestedByUserId, email: u.email };
}

/** Pages are rendered per request; this only drops any cached copy. Outside a request it is a no-op. */
export function revalidate(paths: string[]): void {
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Not in a request (the jobs cron after a restart): nothing is cached to drop.
    }
  }
}

/** A refusal is final; anything thrown is retried once. */
export function asJobError(err: unknown): never {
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
  revalidate([`/opportunities/${opportunityId}/capability`, `/opportunities/${opportunityId}/compliance`, `/opportunities/${opportunityId}/evaluation`, "/pipeline/evaluate", "/pipeline/decide"]);
  return { message: capabilityBuildSummary(res), href: aiJobHref("capability_matrix_build", opportunityId) };
}

export async function handleOpportunityBrief(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const opportunityId = job.resourceId;
  const force = job.payload?.force === true;
  const res = await runAsAiUser(actor.userId, () => generatePursuitBrief({ organizationId: job.organizationId, opportunityId, actor, force })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/opportunities/${opportunityId}`]);
  return {
    message: res.reused ? "Nothing that matters has changed since the last brief; it is the one shown." : res.brief.recommendation ? `The call: ${RECOMMENDATION_LABELS[res.brief.recommendation]}.` : "Ready to read.",
    href: aiJobHref("opportunity_brief", opportunityId),
  };
}

export async function handleCapabilitySuggest(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const opportunityId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => suggestCapabilityAnswers({ organizationId: job.organizationId, opportunityId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/opportunities/${opportunityId}/capability`, `/opportunities/${opportunityId}/compliance`, `/opportunities/${opportunityId}/evaluation`]);
  return { message: capabilitySuggestSummary(res), href: aiJobHref("capability_suggest", opportunityId) };
}

async function reviewContext(job: BackgroundJob) {
  const actor = await jobActor(job);
  return { userId: actor.userId, ctx: { organizationId: job.organizationId, actor: { id: actor.userId, email: actor.email } } };
}

export async function handleSolicitationReview(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const { userId, ctx } = await reviewContext(job);
  const res = await runAsAiUser(userId, () => runSolicitationReview(ctx, job.resourceId)).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  return {
    message: `${res.requirementCount} requirement${res.requirementCount === 1 ? "" : "s"} reviewed${res.stubbed ? " (stub mode: no AI provider is set up)" : ""}.`,
    href: aiJobHref("solicitation_review", job.resourceId),
  };
}

export async function handleSolicitationQuestions(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const { userId, ctx } = await reviewContext(job);
  const res = await runAsAiUser(userId, () => runQuestionGenerator(ctx, job.resourceId)).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  return {
    message: `${res.questionCount} question${res.questionCount === 1 ? "" : "s"} for the agency${res.stubbed ? " (stub mode: no AI provider is set up)" : ""}.`,
    href: aiJobHref("solicitation_questions", job.resourceId),
  };
}

export async function handleCharterDraft(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const opportunityId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => draftCharter({ organizationId: job.organizationId, opportunityId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/opportunities/${opportunityId}/plan`]);
  return {
    message:
      res.dropped > 0
        ? `${res.dropped} claim${res.dropped === 1 ? "" : "s"} did not rest on the records and ${res.dropped === 1 ? "was" : "were"} left out. Read it, edit it and sign it.`
        : "Read it, edit it and sign it.",
    href: aiJobHref("charter_draft", opportunityId),
  };
}

export async function handlePipelineBrief(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const force = job.payload?.force === true;
  const res = await runAsAiUser(actor.userId, () => generatePipelineBrief({ organizationId: job.organizationId, actor, force })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate(["/intelligence"]);
  return {
    message: res.reused ? "Nothing has changed since today's brief; it is the one shown." : "Its priorities and risks are on Intelligence.",
    href: aiJobHref("pipeline_brief", job.organizationId),
  };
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

/** The job's link: the one its run stored, else the kind's page (a review's under its proposal). */
function rowHref(row: Pick<JobRow, "kind" | "resourceId" | "payload" | "result">): string {
  const parentId = typeof row.payload?.parentId === "string" ? row.payload.parentId : undefined;
  return row.result?.href || aiJobHref(row.kind as AiJobKind, row.resourceId, parentId);
}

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
    href: rowHref(row),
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

/** A list of records' newest jobs of one kind (open, or settled in the last day), by record id. */
export async function loadResourceJobs(input: { organizationId: string; userId: string; kind: AiJobKind; resourceIds: string[]; now?: Date }): Promise<Record<string, AiJobView>> {
  const ids = Array.from(new Set(input.resourceIds)).slice(0, 200);
  if (ids.length === 0) return {};
  const since = new Date((input.now ?? new Date()).getTime() - AI_JOB_RIBBON_WINDOW_MS);
  const rows = await db
    .select(JOB_COLUMNS)
    .from(backgroundJobs)
    .leftJoin(users, eq(users.id, backgroundJobs.requestedByUserId))
    .where(
      and(
        eq(backgroundJobs.organizationId, input.organizationId),
        eq(backgroundJobs.kind, input.kind),
        inArray(backgroundJobs.resourceId, ids),
        or(inArray(backgroundJobs.status, ["queued", "running"]), gte(backgroundJobs.createdAt, since)),
      ),
    )
    .orderBy(desc(backgroundJobs.createdAt));
  const out: Record<string, AiJobView> = {};
  for (const r of rows) if (!out[r.resourceId]) out[r.resourceId] = toView(r, input.userId);
  return out;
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
    linkPath: rowHref(row),
  });
  log.info("[ai-jobs]", "settled", { jobId, organizationId, kind, status: row.status });
}
