import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { proposalSections, proposals } from "@/db/schema";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { Panel } from "@/components/ui/Panel";
import { opportunityHasSectionL } from "@/lib/proposal-bootstrap";
import { SECTION_STATUS_COLORS, SECTION_STATUS_LABELS } from "@/lib/proposal-types";
import { safeQuery } from "@/lib/schema-resilience";
import { NextActionPanel } from "@/components/intelligence/NextActionPanel";
import { BootstrapPanel } from "./BootstrapPanel";
import { BrainMinePanel } from "./BrainMinePanel";
import { getBrainMineStatusAction } from "./brain-actions";
import { DraftInsightsPanel } from "./DraftInsightsPanel";
import { ProposalOverviewForm } from "./ProposalOverviewForm";
import { ProposalScanPanel } from "./ProposalScanPanel";
import {
  getStoredProposalScanAction,
  triggerProposalScanIfStaleAction,
} from "./proposal-scan-actions";
import { StageAdvancePanel } from "./StageAdvancePanel";
import { WinThemesPanel } from "./WinThemesPanel";
import { ExportPanel } from "./pdf/ExportPanel";
import {
  getComplianceGateStatusAction,
  getDocxToPdfStatusAction,
  getProposalExportCapabilityAction,
  getProviderStatusAction,
  listRecentRendersAction,
} from "./pdf/export-actions";
import { listProposalTeamCandidates } from "../actions";
import { withAlpha } from "@/lib/theme-colors";

export const dynamic = "force-dynamic";
// BL-STAB-15 part 3a — Build outline, Scan now and Mine into Brain run in
// the background after the click returns, and a failed run once more.
export const maxDuration = 300;

export default async function ProposalOverviewPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [p] = await db
    .select()
    .from(proposals)
    .where(
      and(
        eq(proposals.id, params.id),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!p) notFound();

  const sections = await db
    .select({
      id: proposalSections.id,
      title: proposalSections.title,
      status: proposalSections.status,
      wordCount: proposalSections.wordCount,
      pageLimit: proposalSections.pageLimit,
    })
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, params.id), eq(proposalSections.organizationId, organizationId)));

  const team = await listProposalTeamCandidates();
  const totalWords = sections.reduce((a, s) => a + s.wordCount, 0);
  const approved = sections.filter((s) => s.status === "approved").length;

  const jobOf = (kind: "proposal_outline" | "proposal_scan" | "proposal_mine" | "proposal_pdf" | "proposal_docx" | "proposal_crosswalk") =>
    safeQuery(() => loadResourceJob({ organizationId, userId: user.id, kind, resourceId: p.id }), null, { tag: `proposal.${kind}Job` });

  const [
    recentRenders,
    providerStatus,
    exportCapability,
    docxToPdfStatus,
    complianceGate,
    brainMineStatus,
    storedScan,
    scanTrigger,
    hasSectionL,
    outlineJob,
    scanJob,
    mineJob,
    pdfJob,
    docxJob,
    crosswalkJob,
  ] = await Promise.all([
    listRecentRendersAction(params.id, 5),
    getProviderStatusAction(),
    getProposalExportCapabilityAction(params.id),
    getDocxToPdfStatusAction(),
    getComplianceGateStatusAction(params.id),
    getBrainMineStatusAction(params.id),
    getStoredProposalScanAction(params.id),
    // BL-FB-SCAN-CONTINUOUS — on every page load, ask the trigger to
    // re-scan if the proposal is dirty + outside the debounce window.
    // Fire-and-forget at the server-action layer; we just surface
    // whether a scan was launched so the panel can show a notice.
    triggerProposalScanIfStaleAction(params.id),
    // BL-AIP-5b — whether the outline can be built from Section L.
    safeQuery(
      () => opportunityHasSectionL({ organizationId, opportunityId: p.opportunityId }),
      false,
      { tag: "proposal.hasSectionL" },
    ),
    // BL-STAB-15 part 3a — each button's job, running or just settled.
    jobOf("proposal_outline"),
    jobOf("proposal_scan"),
    jobOf("proposal_mine"),
    // BL-STAB-15 part 3b — the exports' jobs.
    jobOf("proposal_pdf"),
    jobOf("proposal_docx"),
    jobOf("proposal_crosswalk"),
  ]);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="flex flex-col gap-4 xl:col-span-2">
        <Panel title="Proposal details">
          <ProposalOverviewForm
            proposalId={p.id}
            initial={{
              title: p.title,
              notes: p.notes,
              proposalManagerUserId: p.proposalManagerUserId,
              captureManagerUserId: p.captureManagerUserId,
              pricingLeadUserId: p.pricingLeadUserId,
            }}
            team={team}
          />
        </Panel>
        <BootstrapPanel proposalId={p.id} record={p.bootstrap ?? null} hasSectionL={hasSectionL} initialJob={outlineJob} />
        <WinThemesPanel
          proposalId={p.id}
          initial={(p.winThemes ?? []) as { title: string; statement: string }[]}
        />
        <BrainMinePanel proposalId={p.id} initial={brainMineStatus} initialJob={mineJob} />
        <DraftInsightsPanel proposalId={p.id} />
      </div>

      <div className="flex flex-col gap-4">
        {/* BL-NEXT-ACTION 5a — the pursuit's next action, proposal side included. */}
        <NextActionPanel opportunityId={p.opportunityId} />
        <StageAdvancePanel proposalId={p.id} opportunityId={p.opportunityId} currentStage={p.stage} />

        <ExportPanel
          proposalId={p.id}
          initialRenders={recentRenders}
          pdfStatus={providerStatus.pdf.active}
          storageStatus={providerStatus.storage.active}
          exportCapability={exportCapability}
          complianceGate={complianceGate}
          docxToPdfProvider={docxToPdfStatus.active.name}
          initialJobs={{ pdf: pdfJob, docx: docxJob, crosswalk: crosswalkJob }}
        />

        <ProposalScanPanel
          proposalId={p.id}
          initial={storedScan}
          backgroundScanRunning={scanTrigger.triggered}
          initialJob={scanJob}
        />

        <Panel title="Sections" eyebrow={`${approved}/${sections.length} approved · ${totalWords} words`}>
          <ul className="flex flex-col">
            {sections.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-3 border-t border-layer/10 py-2"
              >
                <span className="truncate font-mono text-[12px] text-text">
                  {s.title}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                  style={{
                    color: SECTION_STATUS_COLORS[s.status],
                    backgroundColor: withAlpha(SECTION_STATUS_COLORS[s.status], 0.1),
                    border: `1px solid ${withAlpha(SECTION_STATUS_COLORS[s.status], 0.25)}`,
                  }}
                >
                  {SECTION_STATUS_LABELS[s.status]}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
