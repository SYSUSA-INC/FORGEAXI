"use server";

import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { log } from "@/lib/log";

/**
 * BL-NAV-LIFECYCLE 2c — Analyze: the next Analysis Report for this
 * opportunity. BL-STAB-15 — it runs in the background: this returns as
 * soon as the job is queued (or joins the one already running), so the
 * page stays free; the ribbon says when the report is ready.
 */
export async function startAnalysisAction(input: { opportunityId: string }): Promise<StartAiJobResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  try {
    return await startAiJob({ organizationId, actor: { userId: actor.id, email: actor.email }, kind: "opportunity_analysis", resourceId: opportunityId });
  } catch (err) {
    log.error("[startAnalysisAction]", "could not start the analysis", { opportunityId, error: err });
    return { ok: false, error: "The analysis could not be started just now. Try again." };
  }
}
