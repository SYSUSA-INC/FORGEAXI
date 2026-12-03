/**
 * BL-STAB-15 part 3c — the Outcome tab's buttons that run as background
 * jobs (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1): "Run
 * protest check", "Run AI competitor analysis" and "Draft lessons". Each
 * handler does what the button's server action did (the same gates,
 * rate limits, writes, metering and audit entries) and returns the
 * ribbon's words and link. `src/lib/ai-jobs.ts` starts them.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { runAsAiUser } from "@/lib/ai";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { JobPermanentError } from "@/lib/jobs";
import { draftLessonsForProposal } from "@/lib/lessons-draft";
import { runProtestCheck } from "@/lib/protest-check";
import { runWinnerAnalysis } from "@/lib/winner-analysis";

type Settled = { message: string; href: string };

const TIER: Record<string, string> = { none: "None", weak: "Weak", colorable: "Colorable", strong: "Strong" };

/** "Run protest check" / "Re-run analysis": the check gates, rate-limits, meters and refunds itself. */
export async function handleProposalProtest(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => runProtestCheck({ organizationId: job.organizationId, proposalId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  const href = aiJobHref("proposal_protest", proposalId);
  revalidate([href]);
  const n = res.check.grounds.length;
  return {
    message:
      `Risk tier ${TIER[res.check.riskTier] ?? res.check.riskTier}` +
      (res.check.riskTier === "none" ? ": no viable grounds in the debrief." : `, with ${n} ground${n === 1 ? "" : "s"}.`) +
      (res.check.stubbed ? " (stub mode)" : ""),
    href,
  };
}

/** "Run AI competitor analysis" / "Re-run AI analysis": the USAspending lookup and the AI profile. */
export async function handleProposalWinner(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => runWinnerAnalysis({ organizationId: job.organizationId, proposalId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  const href = aiJobHref("proposal_winner", proposalId);
  revalidate([href]);
  const n = res.competitorAwardsFound;
  return {
    message: `${n} USAspending award${n === 1 ? "" : "s"} found for the competitor.${res.analysis.stubbed ? " (stub mode)" : ""}`,
    href,
  };
}

/** "Draft lessons": proposed lessons from the outcome, the debrief and the reviews. */
export async function handleProposalLessons(job: BackgroundJob): Promise<Settled> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => draftLessonsForProposal({ organizationId: job.organizationId, proposalId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  const href = aiJobHref("proposal_lessons", proposalId);
  revalidate(["/intelligence/lessons", "/", href]);
  return {
    message:
      res.drafted === 0
        ? "Nothing new to add: every lesson ForgeAXI found is already recorded."
        : `${res.drafted} lesson${res.drafted === 1 ? "" : "s"} proposed. Confirm, edit or retire each.`,
    href,
  };
}
