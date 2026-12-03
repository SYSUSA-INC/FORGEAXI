/**
 * BL-STAB-15 part 3a — the Develop buttons that run as background jobs
 * (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1): a proposal's
 * "Build outline", "Scan now" and "Mine into Brain", and a review's
 * "Summarise this round". Each handler does what the button's server
 * action did (the same gates, writes, metering and audit entries) and
 * returns the ribbon's words and link. `src/lib/ai-jobs.ts` starts them.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { runAsAiUser } from "@/lib/ai";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { JobPermanentError } from "@/lib/jobs";
import { autoMapNewProposal } from "@/lib/compliance-automap";
import { log } from "@/lib/log";
import { bootstrapProposal } from "@/lib/proposal-bootstrap";
import { harvestProposal } from "@/lib/proposal-harvest";
import { runProposalScan } from "@/lib/proposal-scan-run";
import { summarizeReview } from "@/lib/review-summary";
import { enforceQuota, ensureFeature, refundQuota } from "@/lib/subscription-gates";

type Settled = { message: string; href: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * "Build outline" / "Rebuild outline", and the outline a new proposal asks
 * for (BL-STAB-15 part 3b: `mode` "create", then the matrix rows are
 * mapped to the final sections when `automap`). Metered like a draft,
 * refunded when it fails.
 */
export async function handleProposalOutline(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const { organizationId } = job;
  const proposalId = job.resourceId;
  const mode = job.payload?.mode === "create" ? "create" : "rebuild";
  // A new proposal's rows are mapped once the outline is settled for good,
  // built or not: a refusal or a failed build keeps the template's sections.
  const mapRows = async () => {
    if (job.payload?.automap !== true) return;
    await autoMapNewProposal({ organizationId, proposalId, actor: { id: actor.userId, email: actor.email } }).catch((err) =>
      log.warn("[handleProposalOutline]", "auto-map failed", { proposalId, error: err }),
    );
  };
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    await mapRows();
    asJobError(err);
  }
  let built: Awaited<ReturnType<typeof bootstrapProposal>>;
  try {
    built = await runAsAiUser(actor.userId, () => bootstrapProposal({ organizationId, proposalId, mode, actor }));
  } catch (err) {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    throw err;
  }
  await mapRows();
  if (!built.ok) {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    throw new JobPermanentError(`${built.error}${mode === "create" ? " The proposal keeps its template's outline." : ""}`);
  }
  revalidate([`/proposals/${proposalId}`, `/proposals/${proposalId}/sections`, `/proposals/${proposalId}/compliance`]);
  const a = built.record.applied;
  return {
    message:
      `${plural(built.record.sections.length, "section")} from Section L · ${a.sectionsInserted} added, ${a.sectionsUpdated} refreshed, ${a.sectionsRemoved} empty removed, ${a.sectionsKept} written kept` +
      (a.themesSeeded ? " · win themes proposed" : "") +
      (a.dueDateSet ? " · due date set" : "") +
      ".",
    href: aiJobHref("proposal_outline", proposalId),
  };
}

/** "Scan now" / "Re-scan": the scan meters, rate-limits and refunds itself. */
export async function handleProposalScan(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => runProposalScan(job.organizationId, proposalId)).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate([`/proposals/${proposalId}`]);
  const score = res.overallScore === "strong" ? "Strong" : res.overallScore === "needs_work" ? "Needs work" : "Critical gaps";
  return {
    message: `${score}, with ${plural(res.sectionIssues.length, "section issue")} and ${plural(res.topRecommendations.length, "recommendation")}.`,
    href: aiJobHref("proposal_scan", proposalId),
  };
}

/** "Mine into Brain" / "Re-mine": index the sections and draft knowledge candidates. */
export async function handleProposalMine(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => harvestProposal({ organizationId: job.organizationId, proposalId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate(["/knowledge-base", "/knowledge-base/import", `/knowledge-base/import/${res.artifactId}`, `/proposals/${proposalId}`]);
  return {
    message: `${res.reused ? "Re-harvested" : "Harvested"} into the Brain: ${res.candidateCount} candidate entr${res.candidateCount === 1 ? "y" : "ies"} ready for review, ${plural(res.embeddedChunks, "chunk")} embedded.`,
    href: `/knowledge-base/import/${res.artifactId}`,
  };
}

/** A review's "Summarise this round" / "Summarise again". */
export async function handleReviewSummary(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const reviewId = job.resourceId;
  const proposalId = typeof job.payload?.parentId === "string" ? job.payload.parentId : undefined;
  const res = await runAsAiUser(actor.userId, () => summarizeReview({ organizationId: job.organizationId, reviewId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  const href = aiJobHref("review_summary", reviewId, proposalId);
  revalidate([href]);
  return {
    message: res.limit
      ? `${res.limit} This summary is read from the comments themselves.`
      : res.stubbed
        ? "Stub mode: no AI provider is set up, so it is read from the comments themselves."
        : res.fallback
          ? "Read from the comments themselves: the AI answer was not usable."
          : `${plural(res.summary.mustFix.length, "must-fix item")} and ${plural(res.summary.nextSteps.length, "next step")}.`,
    href,
  };
}
