"use client";

import { useState } from "react";
import Link from "next/link";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import { StubModeBanner } from "@/components/ui/StubModeBanner";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import type { RecentRenderRow } from "@/lib/proposal-export";
import { startProposalExportAction, type ExportFormat } from "./export-actions";
import type { PdfProviderStatus, StorageProviderStatus } from "./status-types";

type ComplianceGate = {
  blocked: boolean;
  hasMatrix: boolean;
  totalItems: number;
  completeCount: number;
  partialCount: number;
  notAddressedCount: number;
  notApplicableCount: number;
  needsCitationCount: number;
  needsCitationSections: string[];
  summary: string;
};

type Props = {
  proposalId: string;
  initialRenders: RecentRenderRow[];
  pdfStatus: PdfProviderStatus;
  storageStatus: StorageProviderStatus;
  exportCapability: {
    hasDocxTemplate: boolean;
    hasHtmlTemplate: boolean;
    templateName: string;
  };
  complianceGate: ComplianceGate;
  docxToPdfProvider?: "cloudconvert" | "stub";
  /** BL-STAB-15 part 3b — each export's job, running or just settled. */
  initialJobs?: { pdf: AiJobView | null; docx: AiJobView | null; crosswalk: AiJobView | null };
};

export function ExportPanel({
  proposalId,
  initialRenders,
  pdfStatus,
  storageStatus,
  exportCapability,
  complianceGate,
  docxToPdfProvider,
  initialJobs,
}: Props) {
  // BL-STAB-15 part 3b — each render runs in the background: the click
  // returns at once, the page stays free, and the ribbon and the line
  // under the buttons link to the download when it is ready.
  const pdfJob = useAiJob({ kind: "proposal_pdf", resourceId: proposalId, initial: initialJobs?.pdf ?? null });
  const docxJob = useAiJob({ kind: "proposal_docx", resourceId: proposalId, initial: initialJobs?.docx ?? null });
  const crosswalkJob = useAiJob({ kind: "proposal_crosswalk", resourceId: proposalId, initial: initialJobs?.crosswalk ?? null });
  const busy = (j: typeof pdfJob) => j.starting || j.open;
  // BL-AIP-5 — the gate is hard. An override needs a written reason and
  // is only honoured server-side for an org admin or the proposal
  // manager; it is written to the audit log when the export is started.
  const [overrideReason, setOverrideReason] = useState("");
  const override = overrideReason.trim().length >= 10 ? { reason: overrideReason.trim() } : undefined;

  function start(job: typeof pdfJob, format: ExportFormat) {
    void job.start(() => startProposalExportAction(proposalId, { format, override: format === "crosswalk" ? undefined : override }));
  }

  // Disable the proposal export buttons when the gate blocks and no
  // override reason has been written.
  const gateHolds = complianceGate.blocked && !override;

  const stubMode = pdfStatus.name === "stub" || storageStatus.name === "memory";

  return (
    <Panel
      title="Export"
      eyebrow="Generate PDF"
      actions={
        stubMode ? (
          <StubModeBanner variant="pill" />
        ) : (
          <span className="rounded border border-emerald/40 bg-emerald/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-emerald">
            live
          </span>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {stubMode ? (
          <StubModeBanner
            envVar="BROWSERLESS_API_KEY"
            message="Clicking Generate builds the rendered HTML using the proposal's template; the download is the HTML doc, not a real PDF."
          />
        ) : (
          <p className="font-body text-[12px] leading-relaxed text-muted">
            Live mode — clicking <span className="text-text">Generate</span>{" "}
            composes the proposal + template, hands the HTML to{" "}
            {pdfStatus.name === "browserless" ? "Browserless" : pdfStatus.name},
            and stores the result via{" "}
            {storageStatus.name === "r2" ? "Cloudflare R2" : storageStatus.name}.
          </p>
        )}

        {/* BL-FB-CM-GATE — compliance status before the user clicks generate */}
        {complianceGate.hasMatrix || complianceGate.needsCitationCount > 0 ? (
          <div
            className={`rounded-md border px-3 py-2 font-mono text-[11px] ${
              complianceGate.blocked
                ? "border-rose/40 bg-rose/10 text-rose"
                : "border-emerald/40 bg-emerald/10 text-emerald"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="font-semibold uppercase tracking-wider">
                  {complianceGate.blocked
                    ? "Compliance gate blocking export"
                    : "Compliance gate clear"}
                </div>
                <div className="mt-0.5 text-[10px] opacity-90">
                  {complianceGate.summary}
                </div>
              </div>
              <Link
                href={`/proposals/${proposalId}/compliance`}
                className="shrink-0 underline hover:no-underline"
              >
                Open matrix →
              </Link>
            </div>
            {complianceGate.needsCitationCount > 0 ? (
              <div className="mt-1 text-[10px] opacity-90">
                Resolve the [NEEDS CITATION] markers in:{" "}
                {complianceGate.needsCitationSections.join(", ")}.
              </div>
            ) : null}
            {complianceGate.blocked ? (
              <div className="mt-2 flex flex-col gap-1 text-[10px]">
                <label className="uppercase tracking-wider">
                  Override reason (org admin or proposal manager only; audited)
                </label>
                <input
                  className="aur-input text-[11px]"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Why this proposal ships with open gaps (at least 10 characters)"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {exportCapability.hasDocxTemplate ? (
            <button
              type="button"
              onClick={() => start(docxJob, "docx")}
              disabled={gateHolds || busy(docxJob)}
              className="aur-btn aur-btn-primary disabled:opacity-50"
              title={`Render via Word template "${exportCapability.templateName}"`}
            >
              {busy(docxJob) ? "Generating…" : "Download as Word"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => start(pdfJob, "pdf")}
            disabled={gateHolds || busy(pdfJob)}
            className={`aur-btn ${exportCapability.hasDocxTemplate ? "aur-btn-ghost" : "aur-btn-primary"} disabled:opacity-50`}
          >
            {busy(pdfJob)
              ? "Generating…"
              : exportCapability.hasDocxTemplate
                ? "Download as PDF"
                : "Generate"}
          </button>
          {complianceGate.hasMatrix ? (
            <button
              type="button"
              onClick={() => start(crosswalkJob, "crosswalk")}
              disabled={busy(crosswalkJob)}
              className="aur-btn aur-btn-ghost disabled:opacity-50"
              title="Generate the Section L/M crosswalk PDF — ship this with your proposal submission"
            >
              {busy(crosswalkJob) ? "Generating…" : "Crosswalk PDF"}
            </button>
          ) : null}
        </div>

        {!exportCapability.hasDocxTemplate &&
        !exportCapability.hasHtmlTemplate ? (
          <div className="rounded-md border border-amber-400/30 bg-amber-400/5 px-3 py-2 font-mono text-[11px] text-amber-200">
            No template assigned. Pick one under{" "}
            <Link href="/settings/templates" className="underline">
              Settings → Templates
            </Link>{" "}
            for a branded output.
          </div>
        ) : null}

        <ExportJobLine job={docxJob} />
        <ExportJobLine job={pdfJob} />
        <ExportJobLine job={crosswalkJob} />

        {exportCapability.hasDocxTemplate &&
        docxToPdfProvider === "stub" ? (
          <div className="rounded-md border border-layer/10 bg-layer/[0.02] px-3 py-2 font-mono text-[10px] text-muted">
            DOCX→PDF conversion is in stub mode. Set{" "}
            <code className="text-text">CLOUDCONVERT_API_KEY</code> on Vercel to
            get real PDFs from your Word template.
          </div>
        ) : null}

        <div className="border-t border-layer/10 pt-3">
          <div className="font-mono text-[10px] uppercase tracking-label text-subtle">
            Recent renders
          </div>
          {initialRenders.length === 0 ? (
            <div className="mt-2 font-mono text-[11px] text-muted">
              No renders yet.
            </div>
          ) : (
            <ul className="mt-2 flex flex-col">
              {initialRenders.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-2 border-t border-layer/10 py-1.5 font-mono text-[10px] text-muted"
                >
                  <div className="min-w-0 flex-1 truncate">
                    <span className="text-text">
                      {r.contentType === "pdf"
                        ? "PDF"
                        : r.contentType === "docx"
                          ? "DOCX"
                          : "HTML"}
                    </span>{" "}
                    · {Math.max(1, Math.round(r.byteSize / 1024))}KB ·{" "}
                    {new Date(r.renderedAt).toLocaleString()}
                    {r.authorName || r.authorEmail ? (
                      <span className="text-subtle">
                        {" "}
                        · {r.authorName ?? r.authorEmail}
                      </span>
                    ) : null}
                    {r.provider === "stub" ? (
                      <span className="text-rose"> · stub</span>
                    ) : null}
                  </div>
                  <Link
                    href={r.downloadUrl}
                    className="uppercase tracking-widest text-muted hover:text-text"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

/** An export's line: running and who started it, or its download once it is ready. */
function ExportJobLine({ job }: { job: ReturnType<typeof useAiJob> }) {
  // A render's download lasts a day, as the line above it does.
  const v = job.job;
  const done = v?.status === "done" && v.finishedAt != null && Date.now() - new Date(v.finishedAt).getTime() < 24 * 60 * 60_000 && v.href.startsWith("/api/");
  return (
    <div className="flex flex-col gap-1">
      <AiJobStatus job={job.job} error={job.error} align="left" />
      {done ? (
        <a href={v!.href} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-green underline hover:no-underline">
          Download →
        </a>
      ) : null}
    </div>
  );
}
