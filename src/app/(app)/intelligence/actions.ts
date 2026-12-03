"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { getAIProviderStatus } from "@/lib/ai";
import type { BriefFeedback, StoredBrief } from "@/lib/brief-logic";
import { latestBrief, setBriefFeedback, toStoredBrief } from "@/lib/briefs";
import { log } from "@/lib/log";

/**
 * BL-AIP-7a — the pipeline brief is generated, stored and grounded in
 * `src/lib/briefs.ts`; these actions keep the gates.
 */
/**
 * BL-STAB-15 part 2b — the brief runs in the background: this returns as
 * soon as the job is queued (or joins the one already running), so the
 * page stays free; the ribbon says when it is ready.
 */
export async function startPipelineBriefAction(options: { force?: boolean } = {}): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    return await startAiJob({
      organizationId,
      actor: { userId: user.id, email: user.email },
      kind: "pipeline_brief",
      resourceId: organizationId,
      options: { force: options?.force === true },
    });
  } catch (err) {
    log.error("[startPipelineBriefAction]", "could not start the brief", { error: err });
    return { ok: false, error: "The brief could not be started just now. Try again." };
  }
}

export async function getLatestPipelineBriefAction(): Promise<StoredBrief | null> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const row = await latestBrief({ organizationId, kind: "pipeline" });
  return row ? toStoredBrief(row) : null;
}

export async function setPipelineBriefFeedbackAction(
  briefId: string,
  feedback: BriefFeedback,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (feedback !== "useful" && feedback !== "not_useful") {
    return { ok: false, error: "Invalid feedback." };
  }
  return setBriefFeedback({
    organizationId,
    briefId,
    feedback,
    actor: { userId: user.id, email: user.email },
  });
}

export async function getProviderStatusAction() {
  await requireAuth();
  return getAIProviderStatus();
}
