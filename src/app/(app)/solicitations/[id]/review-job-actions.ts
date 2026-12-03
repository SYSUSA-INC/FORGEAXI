"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import {
  getReviewStatus,
  runCapabilityMatrix,
  type ReviewStatusSnapshot,
  type RunCapabilityMatrixResult,
} from "@/lib/solicitation-review-run";

/**
 * BL-23 — the AI document review's actions. BL-STAB-15 part 2a — the
 * review and the question generator run in the background: these return
 * as soon as the job is queued (or join the one already running), so the
 * page stays free; the ribbon says when they are done. The work itself
 * is in `src/lib/solicitation-review-run.ts`.
 */

export async function getReviewStatusAction(solicitationId: string): Promise<ReviewStatusSnapshot> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return getReviewStatus(organizationId, solicitationId);
}

export async function startSolicitationReviewAction(solicitationId: string): Promise<StartAiJobResult> {
  return start("solicitation_review", solicitationId, "The review");
}

export async function startQuestionGeneratorAction(solicitationId: string): Promise<StartAiJobResult> {
  return start("solicitation_questions", solicitationId, "The questionnaire");
}

async function start(kind: "solicitation_review" | "solicitation_questions", solicitationId: string, what: string): Promise<StartAiJobResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const id = String(solicitationId ?? "");
  try {
    return await startAiJob({ organizationId, actor: { userId: actor.id, email: actor.email }, kind, resourceId: id });
  } catch (err) {
    log.error("[review-job-actions]", "could not start", { kind, solicitationId: id, error: err });
    return { ok: false, error: `${what} could not be started just now. Try again.` };
  }
}

/** The solicitation's own capability matrix (a short, windowed run; unchanged). */
export async function runCapabilityMatrixAction(solicitationId: string, options?: { rebuild?: boolean }): Promise<RunCapabilityMatrixResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return runCapabilityMatrix({ organizationId, actor: { id: actor.id, email: actor.email ?? null } }, solicitationId, options);
}
