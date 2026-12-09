/**
 * BL-STAB-15 part 5b — "Reclassify": the AI classifier over up to 50 of
 * the company's artifacts still filed as "other". Moved out of the import
 * page's server actions so it runs as a background job
 * (`knowledge_reclassify`); the same AI calls, writes and audit entry.
 *
 * BL-10 Phase B-2: for each artifact filed as `kind='other'` with text
 * and no AI suggestion yet, runs the classifier and stores the result;
 * a suggestion at or above the threshold is applied, a lower one shows
 * in the import list to accept. Idempotent; one failure doesn't block
 * the rest.
 */
import "server-only";

import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { knowledgeArtifacts } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { CLASSIFY_CONFIDENCE_THRESHOLD, classifyArtifactKind } from "@/lib/knowledge-classify";
import { log } from "@/lib/log";

export async function runClassificationBackfill(input: {
  organizationId: string;
  actor: { userId: string; email: string | null };
}): Promise<{ processed: number; autoApplied: number; lowConfidence: number; skipped: number }> {
  const { organizationId, actor } = input;
  const candidates = await db
    .select({
      id: knowledgeArtifacts.id,
      fileName: knowledgeArtifacts.fileName,
      contentType: knowledgeArtifacts.contentType,
      rawText: knowledgeArtifacts.rawText,
    })
    .from(knowledgeArtifacts)
    .where(
      and(
        eq(knowledgeArtifacts.organizationId, organizationId),
        eq(knowledgeArtifacts.kind, "other"),
        isNull(knowledgeArtifacts.aiSuggestedKind),
        ne(knowledgeArtifacts.rawText, ""),
        // Hard upper bound — keeps a single call from running away
        // on enormous corpora. Admin can re-trigger to drain the rest.
        sql`length(${knowledgeArtifacts.rawText}) > 0`,
      ),
    )
    .limit(50);

  let processed = 0;
  let autoApplied = 0;
  let lowConfidence = 0;
  let skipped = 0;

  for (const c of candidates) {
    try {
      const classified = await classifyArtifactKind({
        organizationId,
        fileName: c.fileName,
        contentType: c.contentType,
        rawText: c.rawText,
      });
      if (!classified.ok || classified.stubbed) {
        skipped += 1;
        continue;
      }
      const shouldApply =
        classified.confidence >= CLASSIFY_CONFIDENCE_THRESHOLD;
      await db
        .update(knowledgeArtifacts)
        .set({
          ...(shouldApply ? { kind: classified.kind } : {}),
          aiSuggestedKind: classified.kind,
          aiClassificationConfidence: classified.confidence,
          aiClassificationReasoning: classified.reasoning,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(knowledgeArtifacts.id, c.id),
            eq(knowledgeArtifacts.organizationId, organizationId),
          ),
        );
      processed += 1;
      if (shouldApply) {
        autoApplied += 1;
      } else {
        lowConfidence += 1;
      }
    } catch (err) {
      log.error("[runKnowledgeClassificationBackfill]", "row failed", {
        error: err,
        artifactId: c.id,
        organizationId,
      });
      skipped += 1;
    }
  }

  // C-16 (BL-TENANT-AUDIT part 2c): one audit row per run, with counts.
  await recordAudit({
    organizationId,
    actor: actor,
    action: "knowledge_artifact.classification_backfill",
    resourceType: "knowledge_artifact",
    metadata: { processed, autoApplied, lowConfidence, skipped },
  });

  return { processed, autoApplied, lowConfidence, skipped };
}
