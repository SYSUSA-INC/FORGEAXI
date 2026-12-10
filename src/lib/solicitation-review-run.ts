/**
 * BL-23 — the AI document review and its question generator for one
 * solicitation (its older per-document capability matrix was removed by
 * BL-STAB-14b item 1, 2026-12-10). Moved out of the page's server actions
 * by BL-STAB-15 part 2a so the review and the questions can run as
 * background jobs (`src/lib/ai-jobs.ts`); the actions in
 * `src/app/(app)/solicitations/[id]/review-job-actions.ts` gate the
 * person and pass their organization in.
 */
import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath as nextRevalidatePath } from "next/cache";
import { db } from "@/db";
import {
  solicitationDocuments,
  solicitationQuestionSets,
  solicitationReviews,
  solicitations,
  type SolicitationQuestion,
  type SolicitationReviewResult,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { ReviewedRequirement } from "@/lib/requirement-review";
import { buildReviewBasis } from "@/lib/review-basis";
import { mergeLmStructures } from "@/lib/solicitation-lm";
import {
  aiRunQuestionGenerator,
  aiRunSolicitationReview,
} from "@/lib/solicitation-ai-review";
import { log } from "@/lib/log";

/** Who runs it: the signed-in person's organization, or a job's starter. */
export type ReviewRunContext = { organizationId: string; actor: { id: string; email: string | null } };

/** Outside a request (a job retried by the cron) there is no cache to drop. */
function revalidatePath(path: string): void {
  try {
    nextRevalidatePath(path);
  } catch {
    // Not in a request.
  }
}

// ────────────────────────────────────────────────────────────────────
// 1. Initiate review
// ────────────────────────────────────────────────────────────────────

export type RunReviewResult =
  | {
      ok: true;
      reviewId: string;
      stubbed: boolean;
      model: string;
      requirementCount: number;
    }
  | { ok: false; error: string };

/**
 * Initiate (or re-run) the deep AI document review for a
 * solicitation. Rate-limited per solicitation. Idempotent — re-runs
 * UPSERT the review row + cascade-invalidate the matrix and
 * question_set so they reflect the new requirements list.
 */
export async function runSolicitationReview(
  ctx: ReviewRunContext,
  solicitationId: string,
): Promise<RunReviewResult> {
  const { organizationId, actor } = ctx;

  // Tenant boundary check + load the parse the review builds on.
  const [doc] = await db
    .select({
      id: solicitations.id,
      title: solicitations.title,
      fileName: solicitations.fileName,
      rawText: solicitations.rawText,
      parseStatus: solicitations.parseStatus,
      setAside: solicitations.setAside,
      extractedRequirements: solicitations.extractedRequirements,
      lmStructure: solicitations.lmStructure,
      sectionLSummary: solicitations.sectionLSummary,
      sectionMSummary: solicitations.sectionMSummary,
    })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, solicitationId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!doc) return { ok: false, error: "Solicitation not found." };

  // BL-STAB-9 — the review builds on the parse's requirements and
  // Sections L and M, so it waits for a finished parse.
  if (doc.parseStatus !== "parsed" || !doc.rawText.trim()) {
    return {
      ok: false,
      error:
        doc.parseStatus === "failed"
          ? "The document's parse failed, and the review builds on it. Fix the parse (Re-parse) first."
          : "The document is still being parsed. The review builds on the parsed requirements; try again when the parse finishes.",
    };
  }

  // Sections L and M: the solicitation's own, else a companion document's
  // (the same merge the solicitation page shows).
  const companionLm = await db
    .select({ lm: solicitationDocuments.lmStructure })
    .from(solicitationDocuments)
    // BL-FILE-ACCESS part 2a — a protected document is left out of what the AI reads.
    .where(and(eq(solicitationDocuments.solicitationId, solicitationId), eq(solicitationDocuments.organizationId, organizationId), eq(solicitationDocuments.protected, false)))
    .orderBy(asc(solicitationDocuments.sortOrder), asc(solicitationDocuments.createdAt));
  const basis = buildReviewBasis({
    requirements: doc.extractedRequirements as ReviewedRequirement[],
    lm: mergeLmStructures([doc.lmStructure, ...companionLm.map((d) => d.lm)]),
    sectionLSummary: doc.sectionLSummary,
    sectionMSummary: doc.sectionMSummary,
  });

  const limit = await enforceRateLimit({
    key: `solicitation-review:${solicitationId}`,
    limit: 5,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    return {
      ok: false,
      error: `Review limit reached. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.`,
    };
  }

  // Mark the review running (UPSERT via existing-row check) so the
  // UI can reflect "running" even if the AI call takes a while.
  const now = new Date();
  const [existing] = await db
    .select({ id: solicitationReviews.id })
    .from(solicitationReviews)
    .where(
      and(
        eq(solicitationReviews.solicitationId, solicitationId),
        eq(solicitationReviews.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(solicitationReviews)
      .set({
        status: "running",
        error: "",
        updatedAt: now,
      })
      .where(and(eq(solicitationReviews.organizationId, organizationId), eq(solicitationReviews.id, existing.id)));
  } else {
    await db.insert(solicitationReviews).values({
      organizationId,
      solicitationId,
      status: "running",
      createdByUserId: actor.id,
    });
  }

  revalidatePath(`/solicitations/${solicitationId}`);

  // Fire the AI call.
  const result = await aiRunSolicitationReview({
    organizationId,
    title: doc.title,
    fileName: doc.fileName,
    rawText: doc.rawText,
    basis: { requirementCount: basis.requirements.length, factors: basis.evaluationFactors.map((f) => f.name) },
  });

  const completedAt = new Date();

  if (!result.ok) {
    await db
      .update(solicitationReviews)
      .set({
        status: "failed",
        error: result.error.slice(0, 1000),
        completedAt,
        updatedAt: completedAt,
      })
      .where(
        and(
          eq(solicitationReviews.solicitationId, solicitationId),
          eq(solicitationReviews.organizationId, organizationId),
        ),
      );
    revalidatePath(`/solicitations/${solicitationId}`);
    return { ok: false, error: result.error };
  }

  // BL-STAB-9 — the requirements, Sections L/M and evaluation factors are
  // the parse's; the AI contributed the judgement.
  const persistedResult: SolicitationReviewResult = {
    summary: result.data.summary,
    sectionL: basis.sectionL,
    sectionM: basis.sectionM,
    requirements: basis.requirements,
    capabilityAreas: basis.capabilityAreas,
    evaluationFactors: basis.evaluationFactors,
    periodOfPerformance: result.data.periodOfPerformance,
    placeOfPerformance: result.data.placeOfPerformance,
    setAside: result.data.setAside || doc.setAside,
    mandatoryCertifications: result.data.mandatoryCertifications,
    flaggedQuestions: result.data.flaggedQuestions,
    basis: { source: "parse", hash: basis.hash, requirementCount: basis.requirements.length },
  };

  await db
    .update(solicitationReviews)
    .set({
      status: "complete",
      result: persistedResult,
      error: "",
      model: `${result.provider}:${result.model}`,
      stubbed: result.stubbed,
      completedAt,
      updatedAt: completedAt,
    })
    .where(
      and(
        eq(solicitationReviews.solicitationId, solicitationId),
        eq(solicitationReviews.organizationId, organizationId),
      ),
    );

  // BL-STAB-9 — the matrix and questions are kept: a requirement keeps
  // its id across re-runs, so the matrix's cells still apply, and
  // requirements new to this review show as not yet scored ("Score
  // remaining"). Cells for requirements no longer listed are not shown.

  // Look up the now-canonical row to return its id.
  const [row] = await db
    .select({ id: solicitationReviews.id })
    .from(solicitationReviews)
    .where(
      and(
        eq(solicitationReviews.solicitationId, solicitationId),
        eq(solicitationReviews.organizationId, organizationId),
      ),
    )
    .limit(1);

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "solicitation.review.run",
    resourceType: "solicitation",
    resourceId: solicitationId,
    metadata: {
      reviewId: row!.id,
      requirementCount: basis.requirements.length,
      basisHash: basis.hash,
      stubbed: result.stubbed,
    },
  });

  revalidatePath(`/solicitations/${solicitationId}`);
  log.info("[runSolicitationReview]", "complete", {
    solicitationId,
    requirementCount: basis.requirements.length,
    stubbed: result.stubbed,
  });

  return {
    ok: true,
    reviewId: row!.id,
    stubbed: result.stubbed,
    model: `${result.provider}:${result.model}`,
    requirementCount: basis.requirements.length,
  };
}

// ────────────────────────────────────────────────────────────────────
// 3. Question generator (gated on completed review)
// ────────────────────────────────────────────────────────────────────

export type RunQuestionGeneratorResult =
  | {
      ok: true;
      questionSetId: string;
      questionCount: number;
      stubbed: boolean;
    }
  | { ok: false; error: string };

export async function runQuestionGenerator(
  ctx: ReviewRunContext,
  solicitationId: string,
): Promise<RunQuestionGeneratorResult> {
  const { organizationId, actor } = ctx;

  const [doc] = await db
    .select({
      id: solicitations.id,
      title: solicitations.title,
      agency: solicitations.agency,
    })
    .from(solicitations)
    .where(
      and(
        eq(solicitations.id, solicitationId),
        eq(solicitations.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!doc) return { ok: false, error: "Solicitation not found." };

  const [review] = await db
    .select()
    .from(solicitationReviews)
    .where(
      and(
        eq(solicitationReviews.solicitationId, solicitationId),
        eq(solicitationReviews.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!review || review.status !== "complete") {
    return {
      ok: false,
      error: "Run the document review first — the question generator builds on top of it.",
    };
  }
  const reviewResult = review.result;

  const limit = await enforceRateLimit({
    key: `solicitation-questions:${solicitationId}`,
    limit: 10,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    return {
      ok: false,
      error: `Question generator limit reached. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.`,
    };
  }

  const result = await aiRunQuestionGenerator({
    organizationId,
    solicitationTitle: doc.title,
    agency: doc.agency,
    reviewSummary: reviewResult.summary,
    sectionL: reviewResult.sectionL,
    sectionM: reviewResult.sectionM,
    requirements: reviewResult.requirements,
    evaluationFactors: reviewResult.evaluationFactors,
    flaggedQuestions: reviewResult.flaggedQuestions,
  });
  if (!result.ok) return { ok: false, error: result.error };

  const questions: SolicitationQuestion[] = result.data.questions;

  const now = new Date();
  const [existing] = await db
    .select({ id: solicitationQuestionSets.id })
    .from(solicitationQuestionSets)
    .where(
      and(
        eq(solicitationQuestionSets.solicitationId, solicitationId),
        eq(solicitationQuestionSets.organizationId, organizationId),
      ),
    )
    .limit(1);

  let questionSetId: string;
  if (existing) {
    await db
      .update(solicitationQuestionSets)
      .set({
        questions,
        model: `${result.provider}:${result.model}`,
        stubbed: result.stubbed,
        solicitationReviewId: review.id,
        updatedAt: now,
      })
      .where(and(eq(solicitationQuestionSets.organizationId, organizationId), eq(solicitationQuestionSets.id, existing.id)));
    questionSetId = existing.id;
  } else {
    const [row] = await db
      .insert(solicitationQuestionSets)
      .values({
        organizationId,
        solicitationId,
        solicitationReviewId: review.id,
        questions,
        model: `${result.provider}:${result.model}`,
        stubbed: result.stubbed,
        createdByUserId: actor.id,
      })
      .returning({ id: solicitationQuestionSets.id });
    if (!row) return { ok: false, error: "Could not save the questionnaire." };
    questionSetId = row.id;
  }

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "solicitation.questions.run",
    resourceType: "solicitation",
    resourceId: solicitationId,
    metadata: {
      questionSetId,
      questionCount: questions.length,
      stubbed: result.stubbed,
    },
  });

  revalidatePath(`/solicitations/${solicitationId}`);
  return {
    ok: true,
    questionSetId,
    questionCount: questions.length,
    stubbed: result.stubbed,
  };
}
