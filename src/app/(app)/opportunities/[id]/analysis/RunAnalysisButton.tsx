"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startAnalysisAction } from "./actions";

/**
 * BL-NAV-LIFECYCLE 2c — runs Analyze. BL-STAB-15 — in the background: the
 * click returns at once, the page stays free, and the page refreshes with
 * the new report when it is done (a ribbon says so on any other page).
 */
export function RunAnalysisButton({ opportunityId, again, initialJob }: { opportunityId: string; again: boolean; initialJob: AiJobView | null }) {
  const { job, open, starting, error, start } = useAiJob({ kind: "opportunity_analysis", resourceId: opportunityId, initial: initialJob });
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className="aur-btn aur-btn-primary" disabled={starting || open} onClick={() => void start(() => startAnalysisAction({ opportunityId }))}>
        {starting ? "Starting…" : open ? "Analyzing…" : again ? "Run the analysis again" : "Run the analysis"}
      </button>
      <AiJobStatus job={job} error={error} />
    </div>
  );
}
