"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import {
  enforceExportGate,
  getComplianceGateStatus,
  getDocxToPdfProviderStatus,
  getProposalExportCapability,
  getProviderStatus,
  listRecentRenders,
  type RecentRenderRow,
} from "@/lib/proposal-export";

/**
 * A proposal's exports, gated: the work is in `src/lib/proposal-export.ts`.
 * BL-STAB-15 part 3b — a render runs in the background: the click checks
 * the compliance gate (an override's reason is audited here, at the
 * click), queues the job (or joins the one already running) and returns;
 * the ribbon links to the download when it is ready.
 */
export type ExportFormat = "pdf" | "docx" | "crosswalk";

export async function startProposalExportAction(
  proposalId: string,
  input: { format: ExportFormat; override?: { reason: string } },
): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const id = String(proposalId ?? "");
  const format = input?.format;
  if (format !== "pdf" && format !== "docx" && format !== "crosswalk") return { ok: false, error: "Unknown export." };
  try {
    // "Download as PDF" goes through the Word template when the proposal has one.
    const viaDocx = format === "pdf" && (await getProposalExportCapability(organizationId, id)).hasDocxTemplate;
    // BL-FB-CM-GATE / BL-AIP-5 — the crosswalk is never gated; the proposal is.
    if (format !== "crosswalk") {
      const gateError = await enforceExportGate(id, organizationId, user, { override: input.override }, viaDocx ? "docx_pdf" : format);
      if (gateError) return { ok: false, error: gateError };
    }
    return await startAiJob({
      organizationId,
      actor: { userId: user.id, email: user.email },
      kind: format === "pdf" ? "proposal_pdf" : format === "docx" ? "proposal_docx" : "proposal_crosswalk",
      resourceId: id,
      options: format === "pdf" ? { viaDocx } : undefined,
    });
  } catch (err) {
    log.error("[startProposalExportAction]", "could not start the export", { proposalId: id, format, error: err });
    return { ok: false, error: "The export could not be started just now. Try again." };
  }
}

export async function listRecentRendersAction(proposalId: string, limit = 10): Promise<RecentRenderRow[]> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return listRecentRenders(organizationId, String(proposalId ?? ""), limit);
}

export async function getProviderStatusAction() {
  await requireAuth();
  return getProviderStatus();
}

/** DOCX→PDF provider status for the export panel banner. */
export async function getDocxToPdfStatusAction() {
  await requireAuth();
  return getDocxToPdfProviderStatus();
}

// BL-FB-CM-GATE — surface the gate state so the ExportPanel can show
// the user why a render might refuse and offer the override toggle.
export async function getComplianceGateStatusAction(proposalId: string): Promise<Awaited<ReturnType<typeof getComplianceGateStatus>>> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getComplianceGateStatus(String(proposalId ?? ""), organizationId);
}

/** Whether the proposal's template supports the .docx path, so the panel shows the right buttons. */
export async function getProposalExportCapabilityAction(proposalId: string) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getProposalExportCapability(organizationId, String(proposalId ?? ""));
}
