"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import { getStoredProposalScan, triggerProposalScanIfStale, type StoredProposalScan } from "@/lib/proposal-scan-run";

/**
 * BL-FB-SCAN-CONTINUOUS — the proposal health scan's gated entries; the
 * work is in `src/lib/proposal-scan-run.ts`. BL-STAB-15 part 3a — "Scan
 * now" runs in the background: the click returns as soon as the job is
 * queued (or joins the one already running), and the panel shows the
 * scan when it is done.
 */
export async function startProposalScanAction(proposalId: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    return await startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind: "proposal_scan", resourceId: String(proposalId ?? "") });
  } catch (err) {
    log.error("[startProposalScanAction]", "could not start the scan", { proposalId, error: err });
    return { ok: false, error: "The scan could not be started just now. Try again." };
  }
}

/** The latest stored scan and whether edits have made it stale; null when none. */
export async function getStoredProposalScanAction(proposalId: string): Promise<StoredProposalScan | null> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getStoredProposalScan(organizationId, String(proposalId ?? ""));
}

/** On page load: re-scan in the background when edits are past the debounce. */
export async function triggerProposalScanIfStaleAction(proposalId: string): Promise<{ triggered: boolean }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return triggerProposalScanIfStale(organizationId, String(proposalId ?? ""));
}
