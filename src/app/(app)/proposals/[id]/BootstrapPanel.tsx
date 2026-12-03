"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { ProposalBootstrapRecord } from "@/db/schema";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startProposalOutlineAction } from "../actions";

/**
 * BL-AIP-5b — what the AI read in Section L and applied to this
 * proposal, with a way to build or rebuild the outline. Written
 * sections are never removed by a rebuild. BL-STAB-15 part 3a — the
 * build runs in the background; the page refreshes with it when done.
 */
export function BootstrapPanel({
  proposalId,
  record,
  hasSectionL,
  initialJob = null,
}: {
  proposalId: string;
  record: ProposalBootstrapRecord | null;
  hasSectionL: boolean;
  initialJob?: AiJobView | null;
}) {
  const job = useAiJob({ kind: "proposal_outline", resourceId: proposalId, initial: initialJob });
  const busy = job.starting || job.open;

  function run() {
    void job.start(() => startProposalOutlineAction(proposalId));
  }

  const applied = record?.applied;
  return (
    <Panel
      title="Outline from Section L"
      eyebrow={
        record
          ? `Built ${record.generatedAt.slice(0, 10)} · ${record.sections.length} sections · prompt ${record.promptVersion}`
          : hasSectionL
            ? "Not built yet"
            : "No parsed solicitation with instructions on this opportunity"
      }
      actions={
        hasSectionL ? (
          <button
            type="button"
            className="aur-btn aur-btn-ghost"
            disabled={busy}
            onClick={run}
            title="Read Section L again and refresh the outline. Sections with text are kept."
          >
            {job.starting ? "Starting…" : job.open ? "Reading Section L…" : record ? "Rebuild outline" : "Build outline"}
          </button>
        ) : null
      }
    >
      <div className="mb-2">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>
      {!record ? (
        <p className="font-mono text-[11px] text-muted">
          {hasSectionL
            ? "Build the outline the instructions to offerors ask for: sections in order with page caps and a brief each, the due date, and proposed win themes. Sections that already have text are kept."
            : "Upload and parse the solicitation on this opportunity first."}
        </p>
      ) : (
        <>
          <ul className="flex flex-col">
            {record.sections.map((s, i) => (
              <li
                key={`${s.title}-${i}`}
                className="border-t border-layer/10 py-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-[12px] text-text">
                    {i + 1}. {s.title}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
                    {s.kind.replace(/_/g, " ")}
                    {s.pageLimit ? ` · ${s.pageLimit} pp` : ""}
                    {s.sourceRef ? ` · ${s.sourceRef}` : ""}
                  </span>
                </div>
                {s.instructions ? (
                  <p className="mt-1 font-body text-[12px] leading-relaxed text-muted">{s.instructions}</p>
                ) : null}
              </li>
            ))}
          </ul>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-muted md:grid-cols-4">
            <div>
              <dt className="text-subtle">Due date</dt>
              <dd className="text-text">
                {record.dueDate ?? "not stated"}
                {applied?.dueDateSet ? " · set" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Themes proposed</dt>
              <dd className="text-text">
                {record.proposedThemes.length}
                {applied?.themesSeeded ? " · seeded" : record.proposedThemes.length ? " · kept yours" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Applied</dt>
              <dd className="text-text">
                {applied
                  ? `${applied.sectionsInserted} added · ${applied.sectionsUpdated} refreshed · ${applied.sectionsRemoved} removed · ${applied.sectionsKept} kept`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Mode</dt>
              <dd className="text-text">{applied?.mode ?? "—"}</dd>
            </div>
          </dl>
          {record.proposedThemes.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1 font-mono text-[11px] text-muted">
              {record.proposedThemes.map((t) => (
                <li key={t.title}>
                  <span className="text-text">{t.title}</span> — {t.statement}
                  {t.rationale ? <span className="text-subtle"> ({t.rationale})</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {record.notes ? (
            <p className="mt-3 font-body text-[12px] leading-relaxed text-muted">{record.notes}</p>
          ) : null}
        </>
      )}
    </Panel>
  );
}
