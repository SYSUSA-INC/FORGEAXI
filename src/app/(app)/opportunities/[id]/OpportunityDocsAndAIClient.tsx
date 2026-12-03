"use client";

import Link from "next/link";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startSolicitationReviewAction } from "../../solicitations/[id]/review-job-actions";

type ReviewStatus = "none" | "pending" | "running" | "complete" | "failed";

type SolicitationRow = {
  id: string;
  title: string;
  solicitationNumber: string;
  hasRawText: boolean;
  parseStatus: string;
  reviewStatus: ReviewStatus;
  reviewComplete: boolean;
  reviewStubbed: boolean;
  questionCount: number;
  questionStubbed: boolean;
};

const STATUS_TONE: Record<ReviewStatus, string> = {
  none: "border-layer/15 bg-layer/5 text-muted",
  pending: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  running: "border-cobalt-400/40 bg-cobalt-400/10 text-cobalt",
  complete: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  failed: "border-rose/40 bg-rose/10 text-rose",
};

const STATUS_LABEL: Record<ReviewStatus, string> = {
  none: "Not started",
  pending: "Pending",
  running: "Running",
  complete: "Reviewed",
  failed: "Failed",
};

/**
 * BL-23b — opportunity-mirror client surface. Renders each linked
 * solicitation as a row with status pills + compact action buttons.
 * Calls the same review-actions used by the primary solicitation
 * surface — single source of truth, no duplicated business logic.
 */
export function OpportunityDocsAndAIClient({
  opportunityId,
  solicitations,
  reviewJobs = {},
}: {
  /** BL-STAB-13f — the Capability page of this opportunity holds the one matrix. */
  opportunityId: string;
  solicitations: SolicitationRow[];
  /** BL-STAB-15 part 2a — each document's newest review job, running or recently settled. */
  reviewJobs?: Record<string, AiJobView>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col">
        {solicitations.map((s) => {
          return (
            <li
              key={s.id}
              className="border-t border-layer/10 py-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/solicitations/${s.id}`}
                    className="font-display text-[13px] font-semibold text-text hover:underline"
                  >
                    {s.title}
                  </Link>
                  <div className="font-mono text-[10px] text-muted">
                    {s.solicitationNumber || "(no solicitation number)"}
                    {s.reviewStubbed || s.questionStubbed ? (
                      <span className="ml-2 text-amber-300">stub mode</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${STATUS_TONE[s.reviewStatus]}`}
                  >
                    {STATUS_LABEL[s.reviewStatus]}
                  </span>
                  {s.questionCount > 0 ? (
                    <span className="rounded border border-violet/40 bg-violet/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-violet">
                      {s.questionCount} question
                      {s.questionCount === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ReviewButton solicitationId={s.id} hasRawText={s.hasRawText} reviewComplete={s.reviewComplete} initialJob={reviewJobs[s.id] ?? null} />
                <Link
                  href={`/opportunities/${opportunityId}/capability`}
                  className="aur-btn aur-btn-ghost"
                  title="Opens this opportunity's capability matrix: every required capability, your answers and your partners'."
                >
                  Open the capability matrix
                </Link>
                <Link
                  href={`/opportunities/${opportunityId}/questionnaire`}
                  className="aur-btn aur-btn-ghost"
                  title="Opens this opportunity's questionnaire: the questions to send to the agency, and the answers it released."
                >
                  Open the questionnaire
                </Link>
                <Link
                  href={`/solicitations/${s.id}`}
                  className="ml-auto font-mono text-[11px] text-cobalt underline-offset-2 hover:underline"
                >
                  Full results →
                </Link>
              </div>

              {!s.hasRawText ? (
                <div className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/[0.06] px-3 py-1.5 font-mono text-[11px] text-amber-200">
                  Waiting on parse pipeline ({s.parseStatus}) — buttons
                  enable once doc text is extracted.
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * BL-STAB-15 part 2a — "Initiate review" runs in the background: the click
 * returns at once, the page stays free, and the row refreshes when the
 * review is done (the ribbon says so on any other page).
 */
function ReviewButton({
  solicitationId,
  hasRawText,
  reviewComplete,
  initialJob,
}: {
  solicitationId: string;
  hasRawText: boolean;
  reviewComplete: boolean;
  initialJob: AiJobView | null;
}) {
  const job = useAiJob({ kind: "solicitation_review", resourceId: solicitationId, initial: initialJob });
  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void job.start(() => startSolicitationReviewAction(solicitationId))}
        disabled={!hasRawText || job.starting || job.open}
        className="aur-btn aur-btn-ghost disabled:opacity-50"
        title={!hasRawText ? "Solicitation hasn't been parsed yet" : reviewComplete ? "Re-run the review with the latest doc text" : "Run the document review"}
      >
        {job.starting ? "Starting…" : job.open ? "Reviewing…" : reviewComplete ? "Re-review" : "Initiate review"}
      </button>
      <AiJobStatus job={job.job} error={job.error} align="left" />
    </span>
  );
}
