"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startReadBidsAction } from "./inbox-actions";

/**
 * BL-SCOUT-INBOX — "Read the bids" on a held, account or failed email in the Bid inbox.
 * BL-STAB-15 part 4a — the read runs in the background; the page stays free.
 */
export function ReadBidsButton({ emailId, label, initialJob = null }: { emailId: string; label: string; initialJob?: AiJobView | null }) {
  const job = useAiJob({ kind: "inbound_email_read", resourceId: emailId, initial: initialJob });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="aur-btn" disabled={job.starting || job.open} onClick={() => void job.start(() => startReadBidsAction(emailId))}>
        {job.starting || job.open ? "Reading…" : label}
      </button>
      <AiJobStatus job={job.job} error={job.error} align="left" />
    </span>
  );
}
