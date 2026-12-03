"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import type { AiJobKind } from "@/lib/ai-jobs-policy";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import { getProtestCheck, type GetProtestCheckResult } from "@/lib/protest-check";
import { getWinnerAnalysis, type GetWinnerAnalysisResult } from "@/lib/winner-analysis";

/**
 * The Outcome tab's AI panels: their gated entries. The work is in
 * `src/lib/protest-check.ts` and `src/lib/winner-analysis.ts`.
 * BL-STAB-15 part 3c — "Run protest check" and "Run AI competitor
 * analysis" run in the background: the click returns as soon as the job
 * is queued (or joins the one already running), and the panel shows the
 * stored result when it is done.
 */
async function start(kind: AiJobKind, proposalId: string, what: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    return await startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind, resourceId: String(proposalId ?? "") });
  } catch (err) {
    log.error("[outcome-ai-actions]", `could not start the ${what}`, { kind, proposalId, error: err });
    return { ok: false, error: `The ${what} could not be started just now. Try again.` };
  }
}

export async function startProtestCheckAction(proposalId: string): Promise<StartAiJobResult> {
  return start("proposal_protest", proposalId, "protest check");
}

export async function startWinnerAnalysisAction(proposalId: string): Promise<StartAiJobResult> {
  return start("proposal_winner", proposalId, "competitor analysis");
}

export async function getProtestCheckAction(proposalId: string): Promise<GetProtestCheckResult> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getProtestCheck(organizationId, String(proposalId ?? ""));
}

export async function getWinnerAnalysisAction(proposalId: string): Promise<GetWinnerAnalysisResult> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getWinnerAnalysis(organizationId, String(proposalId ?? ""));
}
