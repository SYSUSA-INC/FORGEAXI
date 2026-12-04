"use client";

import { useRouter } from "next/navigation";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { startSolicitationReadAction } from "@/app/(app)/solicitations/actions";

/**
 * BL-REVIEW-PAGE — read the document again from the review page (the
 * same background read as Analyze), then wait for it on this page.
 */
export function ReadAgainButton({ id, label = "Read again" }: { id: string; label?: string }) {
  const router = useRouter();
  const job = useAiJob({ kind: "solicitation_read", resourceId: id, initial: null });
  async function readAgain() {
    await job.start(() => startSolicitationReadAction(id));
    router.push(`/pipeline/review?from=${id}`);
    router.refresh();
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="aur-btn" disabled={job.starting || job.open} onClick={() => void readAgain()}>
        {job.starting || job.open ? "Reading…" : label}
      </button>
      {job.error ? <span className="font-body text-[12px] text-red">{job.error}</span> : null}
    </span>
  );
}
