"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";

/**
 * Phase 10f: harvest a submitted proposal back into the corpus.
 *
 * BL-AIP-4b — the harvest itself lives in `src/lib/proposal-harvest.ts`
 * so the brain-index cron can run it for submitted / won proposals that
 * were never harvested.
 *
 * Triggered automatically when a submission is recorded on the Deliver
 * tab (see recordSubmission in src/lib/deliver-store.ts) and when a won outcome is saved;
 * also exposed as the "Mine into Brain" button on the proposal page.
 * BL-STAB-15 part 3a — the button runs it in the background: this returns
 * as soon as the job is queued (or joins the one already running).
 */
export async function startProposalMineAction(proposalId: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    return await startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind: "proposal_mine", resourceId: String(proposalId ?? "") });
  } catch (err) {
    log.error("[startProposalMineAction]", "could not start the mining", { proposalId, error: err });
    return { ok: false, error: "The mining could not be started just now. Try again." };
  }
}
