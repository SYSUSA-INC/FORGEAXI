/**
 * BL-STAB-15 part 5b — the knowledge base's long buttons as background
 * jobs (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1): "Run
 * extraction", "Embed for search" and "Approve all N" (part 5b-2) on a file, and
 * "Reclassify" and both "Embed missing" on the company's knowledge. Each
 * handler does what the button's server action did (the same run, writes
 * and audit entry) and returns the ribbon's words and link.
 * `src/lib/ai-jobs.ts` starts them.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { runAsAiUser } from "@/lib/ai";
import { aiJobHref, isAiJobKind } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { recordAudit } from "@/lib/audit-log";
import { JobPermanentError } from "@/lib/jobs";
import { approveAllPendingForArtifact } from "@/lib/knowledge-approve";
import { embedArtifact, reembedMissingArtifacts } from "@/lib/knowledge-artifact-embed";
import { runClassificationBackfill } from "@/lib/knowledge-classify-backfill";
import { backfillEntryEmbeddings } from "@/lib/knowledge-entry-embed";
import { runKnowledgeExtraction } from "@/lib/knowledge-extraction";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function handleKnowledgeJob(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const kind = job.kind;
  if (!isAiJobKind(kind)) throw new JobPermanentError("Unknown job.");
  const actor = await jobActor(job);
  const organizationId = job.organizationId;
  const id = job.resourceId;
  const href = aiJobHref(kind, id);
  const filePages = ["/knowledge-base", "/knowledge-base/import", `/knowledge-base/import/${id}`];

  switch (kind) {
    case "knowledge_extraction": {
      const res = await runAsAiUser(actor.userId, () => runKnowledgeExtraction({ organizationId, artifactId: id, startedByUserId: actor.userId })).catch(asJobError);
      if (!res.ok) throw new JobPermanentError(res.error);
      await recordAudit({
        organizationId,
        actor,
        action: "knowledge_extraction.run",
        resourceType: "knowledge_extraction_run",
        resourceId: res.runId,
        metadata: {
          artifactId: id,
          candidateCount: res.candidateCount,
          skippedDuplicates: res.skippedDuplicates,
          provider: res.provider,
          model: res.model,
          stubbed: res.stubbed,
          jobId: job.id,
        },
      });
      revalidate(filePages);
      return {
        message: res.candidateCount === 0 ? "No candidates proposed." : `${plural(res.candidateCount, "candidate")} ready to review${res.stubbed ? " (stub mode)" : ""}.`,
        href,
      };
    }
    case "knowledge_embed": {
      const res = await embedArtifact({ organizationId, artifactId: id });
      if (!res.ok) throw new JobPermanentError(res.error);
      revalidate(filePages.slice(1));
      return { message: `${plural(res.chunks, "chunk")} indexed for search${res.stubbed ? " (stub)" : ""}.`, href };
    }
    case "knowledge_approve_all": {
      const res = await approveAllPendingForArtifact({ organizationId, actor, artifactId: id });
      revalidate(filePages);
      return { message: res.pending === 0 ? "Nothing was waiting for approval." : `${plural(res.approved, "candidate")} approved into the knowledge base.`, href };
    }
    case "knowledge_reclassify": {
      const res = await runAsAiUser(actor.userId, () => runClassificationBackfill({ organizationId, actor })).catch(asJobError);
      revalidate(["/knowledge-base/import"]);
      return {
        message: `${plural(res.processed, "file")} classified, ${res.autoApplied} applied, ${res.lowConfidence} to review${res.skipped ? `, ${res.skipped} skipped` : ""}.`,
        href,
      };
    }
    case "knowledge_embed_entries": {
      const res = await backfillEntryEmbeddings(organizationId);
      await recordAudit({
        organizationId,
        actor,
        action: "knowledge_entry.backfill_embeddings",
        resourceType: "knowledge_entry",
        metadata: { embedded: res.embedded, skipped: res.skipped, jobId: job.id },
      });
      revalidate(["/knowledge-base"]);
      return { message: `${plural(res.embedded, "entry", "entries")} embedded${res.skipped ? `, ${res.skipped} skipped` : ""}.`, href };
    }
    case "knowledge_embed_artifacts": {
      const res = await reembedMissingArtifacts(organizationId);
      revalidate(["/knowledge-base/import"]);
      return { message: `${plural(res.embedded, "file")} indexed for search${res.skipped ? `, ${res.skipped} skipped` : ""}.`, href };
    }
    default:
      throw new JobPermanentError("Unknown job.");
  }
}
