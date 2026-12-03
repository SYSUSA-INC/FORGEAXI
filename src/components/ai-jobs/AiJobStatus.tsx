"use client";

import { aiJobRunningLabel, type AiJobView } from "@/lib/ai-jobs-policy";

/**
 * BL-STAB-15 — under a background AI button: that it is running and who
 * started it (decision C: everyone on the record sees it), or how the
 * last run ended when it ended in the last day.
 */
export function AiJobStatus({ job, error, align = "right" }: { job: AiJobView | null; error: string | null; align?: "left" | "right" }) {
  const box = align === "right" ? "max-w-sm text-right text-[12px]" : "text-[13px]";
  if (error) return <p className={`${box} font-body text-red`}>{error}</p>;
  if (!job) return null;
  if (job.open) {
    return (
      <p role="status" className={`${box} font-body text-muted`}>
        {aiJobRunningLabel(job)}. You can leave this page; {job.mine ? "a ribbon at the top says when it is done" : "it refreshes when done"}.
      </p>
    );
  }
  const recent = job.finishedAt && Date.now() - new Date(job.finishedAt).getTime() < 24 * 60 * 60_000;
  if (!recent) return null;
  return job.status === "failed" ? (
    <p className={`${box} font-body text-red`}>{job.message}</p>
  ) : (
    <p className={`${box} font-body text-green`}>{job.message}</p>
  );
}
