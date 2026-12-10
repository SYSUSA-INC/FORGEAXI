"use server";

import { and, asc, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  knowledgeArtifacts,
  knowledgeExtractionCandidates,
  knowledgeExtractionRuns,
  type KnowledgeExtractionDecision,
  type KnowledgeKind,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import { startAiJob } from "@/lib/ai-jobs";
import type { StartAiJobResult } from "@/lib/ai-jobs-policy";
import { approveCandidate } from "@/lib/knowledge-approve";
import { log } from "@/lib/log";

/** @deprecated kept for the shape of older callers; the run is a job now. */
export type StartExtractionResult =
  | {
      ok: true;
      runId: string;
      candidateCount: number;
      stubbed: boolean;
    }
  | { ok: false; error: string };

/**
 * "Run extraction": a Brain extraction pass over an artifact. BL-STAB-15
 * part 5b — a background job (`knowledge_extraction`, the run and its
 * audit in `src/lib/ai-jobs-knowledge.ts`); this returns as soon as it is
 * queued, and the ribbon says how many candidates it proposed.
 */
export async function startKnowledgeExtractionAction(artifactId: string): Promise<StartAiJobResult> {
  return startKnowledgeJob("knowledge_extraction", artifactId);
}

/** "Embed for search" on one artifact (BL-STAB-15 part 5b, job `knowledge_embed`). */
export async function startArtifactEmbedAction(artifactId: string): Promise<StartAiJobResult> {
  return startKnowledgeJob("knowledge_embed", artifactId);
}

async function startKnowledgeJob(kind: "knowledge_extraction" | "knowledge_embed" | "knowledge_approve_all", artifactId: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  try {
    return await startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind, resourceId: String(artifactId ?? "") });
  } catch (err) {
    log.error("[startKnowledgeJob]", "could not start", { kind, error: err });
    return { ok: false, error: "It could not be started just now. Try again." };
  }
}

export type CandidateRow = {
  id: string;
  kind: KnowledgeKind;
  title: string;
  body: string;
  tags: string[];
  sourceExcerpt: string;
  decision: KnowledgeExtractionDecision;
  decidedAt: string | null;
  promotedEntryId: string | null;
  runId: string;
  createdAt: string;
};

export type RunRow = {
  id: string;
  status: string;
  candidateCount: number;
  provider: string;
  model: string;
  errorMessage: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export async function getArtifactWithCandidatesAction(artifactId: string) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [artifact] = await db
    .select()
    .from(knowledgeArtifacts)
    .where(
      and(
        eq(knowledgeArtifacts.id, artifactId),
        eq(knowledgeArtifacts.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!artifact) return null;

  const candidates = await db
    .select()
    .from(knowledgeExtractionCandidates)
    .where(
      and(
        eq(knowledgeExtractionCandidates.artifactId, artifactId),
        eq(knowledgeExtractionCandidates.organizationId, organizationId),
      ),
    )
    .orderBy(asc(knowledgeExtractionCandidates.createdAt));

  const runs = await db
    .select()
    .from(knowledgeExtractionRuns)
    .where(
      and(
        eq(knowledgeExtractionRuns.artifactId, artifactId),
        eq(knowledgeExtractionRuns.organizationId, organizationId),
      ),
    )
    .orderBy(desc(knowledgeExtractionRuns.createdAt))
    .limit(20);

  return {
    artifact,
    candidates: candidates.map<CandidateRow>((c) => ({
      id: c.id,
      kind: c.kind,
      title: c.title,
      body: c.body,
      tags: c.tags ?? [],
      sourceExcerpt: c.sourceExcerpt,
      decision: c.decision,
      decidedAt: c.decidedAt ? c.decidedAt.toISOString() : null,
      promotedEntryId: c.promotedEntryId,
      runId: c.runId,
      createdAt: c.createdAt.toISOString(),
    })),
    runs: runs.map<RunRow>((r) => ({
      id: r.id,
      status: r.status,
      candidateCount: r.candidateCount,
      provider: r.provider,
      model: r.model,
      errorMessage: r.errorMessage,
      startedAt: r.startedAt ? r.startedAt.toISOString() : null,
      finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
    })),
  };
}

export type ApproveResult =
  | { ok: true; entryId: string }
  | { ok: false; error: string };

/**
 * Approve a candidate → create a knowledge_entry row and link it back
 * to the candidate via promoted_entry_id. Idempotent: returns the
 * existing entry id if already approved.
 */
export async function approveCandidateAction(
  candidateId: string,
  patch?: { title?: string; body?: string; tags?: string[] },
): Promise<ApproveResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  // BL-STAB-15 part 5b — the work is `approveCandidate` (src/lib/knowledge-approve.ts), shared with "Approve all N"'s job.
  const res = await approveCandidate({ organizationId, actor: { userId: user.id, email: user.email ?? null }, candidateId, patch });
  if (!res.ok) return res;
  revalidatePath("/knowledge-base");
  revalidatePath(`/knowledge-base/import/${res.artifactId}`);
  return { ok: true, entryId: res.entryId };
}

export async function rejectCandidateAction(
  candidateId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  await db
    .update(knowledgeExtractionCandidates)
    .set({
      decision: "rejected",
      decidedByUserId: user.id,
      decidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(knowledgeExtractionCandidates.id, candidateId),
        eq(knowledgeExtractionCandidates.organizationId, organizationId),
      ),
    );

  await recordAudit({
    organizationId,
    actor: { userId: user.id, email: user.email },
    action: "knowledge_extraction.dismiss",
    resourceType: "knowledge_extraction_candidate",
    resourceId: candidateId,
  });

  revalidatePath("/knowledge-base");
  return { ok: true };
}

/**
 * Re-open a rejected or approved candidate (e.g. user wants to undo).
 * Doesn't delete a promoted entry — that's a separate action.
 */
export async function resetCandidateAction(
  candidateId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  await db
    .update(knowledgeExtractionCandidates)
    .set({
      decision: "pending",
      decidedByUserId: null,
      decidedAt: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(knowledgeExtractionCandidates.id, candidateId),
        eq(knowledgeExtractionCandidates.organizationId, organizationId),
      ),
    );

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "knowledge_extraction.reset",
    resourceType: "knowledge_extraction_candidate",
    resourceId: candidateId,
  });

  return { ok: true };
}

/**
 * "Approve all N": every pending candidate of the artifact. BL-STAB-15
 * part 5b-2 — a background job (`knowledge_approve_all`), since each
 * approval embeds its entry; this returns as soon as it is queued.
 */
export async function startApproveAllAction(artifactId: string): Promise<StartAiJobResult> {
  return startKnowledgeJob("knowledge_approve_all", artifactId);
}
