"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startClassificationBackfillAction } from "./actions";

/**
 * "Reclassify": the AI classifier over up to 50 files still filed as
 * "other". BL-STAB-15 part 5b — a background job: the click returns at
 * once, the page stays free and the ribbon (and the line under the
 * button) says how many were classified.
 */
export function ClassifyBackfillButton({
  candidateCount,
  organizationId,
  initialJob,
}: {
  candidateCount: number;
  organizationId: string;
  initialJob: AiJobView | null;
}) {
  const job = useAiJob({ kind: "knowledge_reclassify", resourceId: organizationId, initial: initialJob });
  const busy = job.starting || job.open;

  if (candidateCount === 0 && !job.job && !job.error) return null;

  return (
    <div className="rounded-md border border-violet/30 bg-violet/5 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-violet">
            AI classification backfill
          </div>
          <div className="mt-1 font-mono text-[11px] text-text">
            {candidateCount} artifact{candidateCount === 1 ? "" : "s"} with{" "}
            <code>kind=&quot;other&quot;</code> and no AI suggestion yet.
            Processes up to 50 per click.
          </div>
        </div>
        <button
          type="button"
          onClick={() => job.start(() => startClassificationBackfillAction())}
          disabled={busy || candidateCount === 0}
          className="aur-btn aur-btn-primary disabled:opacity-60"
        >
          {job.starting ? "Starting…" : job.open ? "Classifying…" : "Reclassify"}
        </button>
      </div>
      <div className="mt-2">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>
    </div>
  );
}
