/**
 * BL-STAB-15 part 5b — approving a Brain candidate, moved out of the
 * candidate page's server actions so "Approve all N" can run as a
 * background job: the same writes, embedding and audit entry. The
 * caller revalidates its pages.
 */
import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { knowledgeArtifacts, knowledgeEntries, knowledgeExtractionCandidates } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { embedKnowledgeEntry } from "@/lib/knowledge-entry-embed";
import { scoreKnowledgeEntry } from "@/lib/knowledge-quality";
import { log } from "@/lib/log";

export type ApproveResult = { ok: true; entryId: string; artifactId: string } | { ok: false; error: string };

type Actor = { userId: string; email: string | null };

/** Promote one candidate into the knowledge base (with the reviewer's edits, if any). */
export async function approveCandidate(input: {
  organizationId: string;
  actor: Actor;
  candidateId: string;
  patch?: { title?: string; body?: string; tags?: string[] };
}): Promise<ApproveResult> {
  const { organizationId, actor, candidateId, patch } = input;
  const [c] = await db
    .select()
    .from(knowledgeExtractionCandidates)
    .where(
      and(
        eq(knowledgeExtractionCandidates.id, candidateId),
        eq(knowledgeExtractionCandidates.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!c) return { ok: false, error: "Candidate not found." };

  if (c.decision === "approved" && c.promotedEntryId) {
    return { ok: true, entryId: c.promotedEntryId, artifactId: c.artifactId };
  }
  if (c.decision === "rejected") {
    return {
      ok: false,
      error: "Candidate is rejected — un-reject it first to approve.",
    };
  }

  const finalTitle = (patch?.title ?? c.title).trim().slice(0, 256);
  const finalBody = (patch?.body ?? c.body).trim().slice(0, 8000);
  const finalTags =
    patch?.tags !== undefined
      ? patch.tags
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 16)
      : (c.tags ?? []);

  if (!finalTitle || !finalBody) {
    return {
      ok: false,
      error: "Title and body are required before approving.",
    };
  }

  // BL-AIP-4 — the promoted entry inherits the source artifact's outcome
  // (won / lost …) so retrieval's outcome boost applies from day one, and
  // is quality-scored on creation like a manually authored entry.
  const [sourceArtifact] = await db
    .select({ outcomeLabel: knowledgeArtifacts.outcomeLabel })
    .from(knowledgeArtifacts)
    .where(
      and(
        eq(knowledgeArtifacts.id, c.artifactId),
        eq(knowledgeArtifacts.organizationId, organizationId),
      ),
    )
    .limit(1);
  const metadata = {
    ...(typeof c.metadata === "object" && c.metadata
      ? (c.metadata as Record<string, string | number | boolean>)
      : {}),
    sourceArtifactId: c.artifactId,
    sourceCandidateId: c.id,
    sourceRunId: c.runId,
  };
  const quality = scoreKnowledgeEntry({
    kind: c.kind,
    title: finalTitle,
    body: finalBody,
    tags: finalTags,
    metadata,
  });

  const [entry] = await db
    .insert(knowledgeEntries)
    .values({
      organizationId,
      kind: c.kind,
      title: finalTitle,
      body: finalBody,
      tags: finalTags,
      metadata,
      outcomeLabel: sourceArtifact?.outcomeLabel ?? "none",
      qualityScore: quality.score,
      qualityScoreFactors: quality.factors,
      qualityScoredAt: new Date(),
      createdByUserId: actor.userId,
    })
    .returning({ id: knowledgeEntries.id });
  if (!entry) return { ok: false, error: "Could not create knowledge entry." };

  await db
    .update(knowledgeExtractionCandidates)
    .set({
      decision: "approved",
      decidedByUserId: actor.userId,
      decidedAt: new Date(),
      promotedEntryId: entry.id,
      // Persist any patches the reviewer made before approving.
      title: finalTitle,
      body: finalBody,
      tags: finalTags,
      updatedAt: new Date(),
    })
    .where(and(eq(knowledgeExtractionCandidates.id, c.id), eq(knowledgeExtractionCandidates.organizationId, organizationId)));

  // Embed the new entry so Brain Suggest can rank it via real cosine
  // similarity. Best-effort: failures don't block the approval — the
  // backfill action can fix it later.
  // The helper returns { ok: false } rather than throwing, so the old
  // `.catch` never saw a failure; check the result explicitly.
  const embedded = await embedKnowledgeEntry(
    organizationId,
    entry.id,
    finalTitle,
    finalBody,
  ).catch((err) => ({ ok: false as const, error: err instanceof Error ? err.message : String(err) }));
  if (!embedded.ok) {
    log.warn("[approveCandidate]", "embed failed (non-fatal)", {
      entryId: entry.id,
      error: embedded.error,
    });
  }

  await recordAudit({
    organizationId,
    actor: actor,
    action: "knowledge_extraction.promote",
    resourceType: "knowledge_extraction_candidate",
    resourceId: c.id,
    metadata: {
      entryId: entry.id,
      artifactId: c.artifactId,
      runId: c.runId,
      kind: c.kind,
    },
  });

  return { ok: true, entryId: entry.id, artifactId: c.artifactId };
}

/** "Approve all N": every pending candidate of the artifact, one after another, then one audit entry. */
export async function approveAllPendingForArtifact(input: {
  organizationId: string;
  actor: Actor;
  artifactId: string;
}): Promise<{ ok: true; pending: number; approved: number }> {
  const { organizationId, actor, artifactId } = input;
  const pending = await db
    .select({ id: knowledgeExtractionCandidates.id })
    .from(knowledgeExtractionCandidates)
    .where(
      and(
        eq(knowledgeExtractionCandidates.artifactId, artifactId),
        eq(knowledgeExtractionCandidates.organizationId, organizationId),
        eq(knowledgeExtractionCandidates.decision, "pending"),
      ),
    );
  let approved = 0;
  for (const row of pending) {
    const r = await approveCandidate({ organizationId, actor, candidateId: row.id });
    if (r.ok) approved += 1;
  }
  await recordAudit({
    organizationId,
    actor,
    action: "knowledge_extraction.bulk_promote",
    resourceType: "knowledge_artifact",
    resourceId: artifactId,
    metadata: { pending: pending.length, approved },
  });
  return { ok: true, pending: pending.length, approved };
}
