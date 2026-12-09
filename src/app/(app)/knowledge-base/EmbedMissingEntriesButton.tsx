"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startEntryEmbedBackfillAction } from "./actions";

/**
 * Small admin tool that embeds the curated entries without a vector, so
 * the Brain uses real cosine similarity for entries that predate the
 * embeddings work. BL-STAB-15 part 5b — a background job: the click
 * returns at once, the page stays free and the ribbon says how it went.
 */
export function EmbedMissingEntriesButton({ organizationId, initialJob }: { organizationId: string; initialJob: AiJobView | null }) {
  const job = useAiJob({ kind: "knowledge_embed_entries", resourceId: organizationId, initial: initialJob });
  const busy = job.starting || job.open;
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => job.start(() => startEntryEmbedBackfillAction())}
        disabled={busy}
        title="Embed any curated entries that don't yet have a vector. Safe to re-run; idempotent. Needs OPENAI_API_KEY for live embeddings."
        className="aur-btn aur-btn-ghost disabled:opacity-60"
      >
        {job.starting ? "Starting…" : job.open ? "Embedding…" : "Embed missing"}
      </button>
      <AiJobStatus job={job.job} error={job.error} />
    </div>
  );
}
