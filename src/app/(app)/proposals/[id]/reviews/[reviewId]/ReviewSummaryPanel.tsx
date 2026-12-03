"use client";

import { useState } from "react";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { ReviewAiSummary } from "@/db/schema";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { summaryMarkdown } from "@/lib/review-workflow-logic";
import { startReviewSummaryAction } from "../actions";

/**
 * BL-FB-X-COLOR-TEAM Slice 2 — the debrief of the round: themes across
 * reviewers, what must be fixed, what to keep, what the lead does next.
 * Generated on demand, stored on the round, copied as Markdown.
 * BL-STAB-15 part 3a — written in the background; the page refreshes
 * with it when done, and the job's line says how it went (stub mode, a
 * monthly limit, or read from the comments themselves).
 */
export function ReviewSummaryPanel({ reviewId, summary, summaryAt, initialJob = null }: { reviewId: string; summary: ReviewAiSummary | null; summaryAt: string | null; initialJob?: AiJobView | null }) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const job = useAiJob({ kind: "review_summary", resourceId: reviewId, initial: initialJob });
  const busy = job.starting || job.open;

  function run() {
    setError(null);
    void job.start(() => startReviewSummaryAction({ reviewId }));
  }

  async function copy() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summaryMarkdown(summary));
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      setError("Could not copy to the clipboard.");
    }
  }

  const list = (title: string, items: string[], box = false) =>
    items.length ? (
      <div>
        <div className="font-mono text-[10px] uppercase tracking-label text-subtle">{title}</div>
        <ul className="mt-1 flex flex-col gap-0.5">
          {items.map((m, i) => (
            <li key={i} className="font-body text-[12px] leading-relaxed text-text">
              {box ? "☐ " : "· "}
              {m}
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <Panel
      title="Round debrief"
      eyebrow={summaryAt ? `Summarised ${new Date(summaryAt).toLocaleString()}${summary?.fallback ? " · from the comments themselves" : summary?.model ? ` · ${summary.model}` : ""}` : "AI summary of the consolidated comments"}
      accent="plum"
      actions={
        <div className="flex items-center gap-2">
          {summary ? (
            <button type="button" onClick={() => void copy()} className="aur-btn aur-btn-ghost">
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
          <button type="button" onClick={run} disabled={busy} className="aur-btn aur-btn-primary disabled:opacity-50">
            {job.starting ? "Starting…" : job.open ? "Reading…" : summary ? "Summarise again" : "Summarise this round"}
          </button>
        </div>
      }
    >
      {error ? <div className="mb-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">{error}</div> : null}
      <div className="mb-2">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>
      {!summary ? (
        <p className="font-body text-[12px] text-muted">
          One click reads every reviewer's comments, the verdicts and the checklist, and writes the debrief: themes, must-fix items, strengths to keep, next steps. Counts one AI request.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="font-display text-[14px] font-semibold leading-snug text-text">{summary.headline}</p>
          {summary.themes.length ? (
            <div>
              <div className="font-mono text-[10px] uppercase tracking-label text-subtle">Themes</div>
              <ul className="mt-1 flex flex-col divide-y divide-layer/10">
                {summary.themes.map((t, i) => (
                  <li key={i} className="px-1 py-3 transition-colors hover:bg-cobalt-400/[0.06]">
                    <div className="font-body text-[12px] font-semibold text-text">{t.title}</div>
                    <div className="font-body text-[12px] leading-relaxed text-muted">{t.detail}</div>
                    {t.sections.length ? <div className="mt-1 font-mono text-[10px] text-subtle">{t.sections.join(" · ")}</div> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {list("Must fix", summary.mustFix, true)}
          {list("Strengths to keep", summary.strengths)}
          {list("Next steps", summary.nextSteps)}
        </div>
      )}
    </Panel>
  );
}
