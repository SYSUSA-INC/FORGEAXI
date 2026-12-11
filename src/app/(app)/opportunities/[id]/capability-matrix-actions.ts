"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { companies, opportunityCapabilityMatrices } from "@/db/schema";
import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { recordAudit } from "@/lib/audit-log";
import { refreshEvaluationFromMatrix } from "@/lib/evaluation-auto-store";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { log } from "@/lib/log";
import { saveMatrixReport } from "@/lib/opportunity-report-store";
import { enterPartnerAnswer } from "@/lib/partner-invite-store";
import {
  CAPABILITY_ADDED_MAX,
  CAPABILITY_ANSWER_VALUES,
  CAPABILITY_EVIDENCE_MAX,
  CAPABILITY_QUESTION_TEXT_MAX,
  CAPABILITY_ROW_COMMENT_MAX,
  clampPartialPercent,
  type CapabilityAnswer,
  type CapabilityAnswerValue,
  type CapabilityQuestion,
} from "@/lib/capability-matrix-types";

/**
 * BL-CAP-MATRIX phase A — the capability questionnaire. FORGE drafts the
 * questions from the opportunity's parsed solicitation(s); a person reviews,
 * edits and answers them. Phase C adds suggested answers: FORGE pre-fills
 * from the solicitation's scored matrix, earlier questionnaires, past
 * performance and the knowledge base; nothing counts until a person
 * confirms it (coverage and PWin read `answers` only).
 */

type Result = { ok: true } | { ok: false; error: string };

async function loadMatrix(opportunityId: string, organizationId: string) {
  const [row] = await db
    .select()
    .from(opportunityCapabilityMatrices)
    .where(
      and(
        eq(opportunityCapabilityMatrices.opportunityId, opportunityId),
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
      ),
    )
    .limit(1);
  return row ?? null;
}

function evaluationPath(opportunityId: string): string {
  return `/opportunities/${opportunityId}/evaluation`;
}

/** BL-NAV-LIFECYCLE 2b — the questionnaire's own page, the Evaluation tab's summary and the Evaluate list. */
function revalidateMatrix(opportunityId: string): void {
  revalidatePath(`/opportunities/${opportunityId}/capability`);
  revalidatePath(evaluationPath(opportunityId));
  revalidatePath("/pipeline/evaluate");
  revalidatePath("/pipeline/decide");
}

/**
 * BL-STAB-13h (owner, 2026-12-02: "I should be able to add questions") —
 * a row a person adds by hand: its wording, its area and its weight. It
 * cites no requirement, counts in coverage like any other row, is sent
 * to partners with the rest, and a rebuild keeps it.
 */
export async function addCapabilityQuestionAction(input: { opportunityId: string; text: string; area: string; kind: "shall" | "should" | "may" }): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const text = String(input?.text ?? "").replace(/\s+/g, " ").trim().slice(0, CAPABILITY_QUESTION_TEXT_MAX);
  if (text.length < 8) return { ok: false, error: "Write the required capability out (at least 8 characters)." };
  const area = String(input?.area ?? "").replace(/\s+/g, " ").trim().slice(0, 40) || "General";
  const kind = (["shall", "should", "may"] as const).find((k) => k === input?.kind) ?? "shall";

  const row = await loadMatrix(String(input?.opportunityId ?? ""), organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (row.questions.filter((q) => q.added).length >= CAPABILITY_ADDED_MAX) return { ok: false, error: `A matrix takes at most ${CAPABILITY_ADDED_MAX} rows added by hand.` };
  if (row.questions.some((q) => q.text.trim().toLowerCase() === text.toLowerCase())) return { ok: false, error: "The matrix already has a row with that wording." };
  // An area that differs only in case is the same area, as in a build.
  const sameArea = row.questions.find((q) => q.area.toLowerCase() === area.toLowerCase())?.area ?? area;
  // Never an id a removed row had: a partner's answer to that row may still be stored under it.
  const question: CapabilityQuestion = { id: `u${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, text, refs: [], kind, area: sameArea, added: true };
  await db
    .update(opportunityCapabilityMatrices)
    .set({ questions: [...row.questions, question], updatedAt: new Date() })
    .where(and(eq(opportunityCapabilityMatrices.id, row.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.add",
    resourceType: "opportunity",
    resourceId: row.opportunityId,
    metadata: { questionId: question.id, area: sameArea, kind },
  });
  revalidateMatrix(row.opportunityId);
  return { ok: true };
}

/**
 * BL-STAB-13h (owner, 2026-12-02: "I should be able to unselect it") —
 * take our answer off a row: it is unanswered again, and coverage and
 * PWin stop counting it.
 */
export async function clearCapabilityAnswerAction(input: { opportunityId: string; questionId: string }): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const questionId = String(input?.questionId ?? "");
  const row = await loadMatrix(String(input?.opportunityId ?? ""), organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.answers[questionId]) return { ok: true };
  const answers = { ...row.answers };
  delete answers[questionId];
  await db
    .update(opportunityCapabilityMatrices)
    .set({ answers, updatedAt: new Date() })
    .where(and(eq(opportunityCapabilityMatrices.id, row.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.clear_answer",
    resourceType: "opportunity",
    resourceId: row.opportunityId,
    metadata: { questionId },
  });
  await refreshEvaluationFromMatrix(organizationId, row.opportunityId, { userId: actor.id, email: actor.email });
  revalidateMatrix(row.opportunityId);
  return { ok: true };
}

/**
 * BL-STAB-13d — the Comments column: one note per row of the matrix.
 * Ours only; a partner's link never shows it. An empty note removes it.
 */
export async function saveCapabilityRowCommentAction(input: { opportunityId: string; questionId: string; comment: string }): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const questionId = String(input?.questionId ?? "");
  const comment = String(input?.comment ?? "").trim().slice(0, CAPABILITY_ROW_COMMENT_MAX);

  const row = await loadMatrix(String(input?.opportunityId ?? ""), organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.questions.some((q) => q.id === questionId)) return { ok: false, error: "That capability is no longer in the matrix." };
  const rowComments = { ...(row.rowComments ?? {}) };
  if ((rowComments[questionId] ?? "") === comment) return { ok: true };
  if (comment) rowComments[questionId] = comment;
  else delete rowComments[questionId];
  await db
    .update(opportunityCapabilityMatrices)
    .set({ rowComments, updatedAt: new Date() })
    .where(and(eq(opportunityCapabilityMatrices.id, row.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.comment",
    resourceType: "opportunity",
    resourceId: row.opportunityId,
    metadata: { questionId, length: comment.length },
  });
  revalidatePath(`/opportunities/${row.opportunityId}/capability`);
  return { ok: true };
}

/**
 * BL-STAB-13d — fill (or clear, with `answer: null`) one cell of a
 * partner's column on the partner's behalf. The cell then says who
 * entered it. The partner's own link can still change it.
 */
export async function enterPartnerAnswerAction(input: {
  opportunityId: string;
  partnerId: string;
  questionId: string;
  answer: { answer: "yes" | "partial" | "no"; percent?: number | null; evidence?: string } | null;
}): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await enterPartnerAnswer({
    organizationId,
    opportunityId,
    partnerId: String(input?.partnerId ?? ""),
    questionId: String(input?.questionId ?? ""),
    answer: input?.answer ?? null,
    actor: { userId: actor.id, email: actor.email },
  });
  if (res.ok) {
    revalidatePath(`/opportunities/${opportunityId}/capability`);
    revalidatePath(`/opportunities/${opportunityId}/partners`);
    revalidatePath("/pipeline/capture");
  }
  return res;
}

/**
 * BL-STAB-15 — Build runs in the background: this returns as soon as the
 * job is queued (or joins the one already running); the page stays free
 * and the ribbon says when the matrix is ready.
 */
export async function startCapabilityBuildAction(input: { opportunityId: string }): Promise<StartAiJobResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  try {
    return await startAiJob({ organizationId, actor: { userId: actor.id, email: actor.email }, kind: "capability_matrix_build", resourceId: opportunityId });
  } catch (err) {
    log.error("[startCapabilityBuildAction]", "could not start the build", { opportunityId, error: err });
    return { ok: false, error: "The build could not be started just now. Try again." };
  }
}

export async function answerCapabilityQuestionAction(input: {
  opportunityId: string;
  questionId: string;
  value: CapabilityAnswerValue;
  evidence: string;
  partnerCompanyId: string | null;
  /** BL-NAV-LIFECYCLE 2b — a Partial's percentage (5..95). */
  percent?: number | null;
  /** True when the person confirmed FORGE's suggestion as given. */
  fromSuggestion?: boolean;
}): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!CAPABILITY_ANSWER_VALUES.includes(input.value)) return { ok: false, error: "Pick an answer." };
  const evidence = input.evidence.trim().slice(0, CAPABILITY_EVIDENCE_MAX);

  const row = await loadMatrix(input.opportunityId, organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.questions.some((q) => q.id === input.questionId)) {
    return { ok: false, error: "That capability is no longer in the matrix." };
  }

  let partnerCompanyId: string | null = null;
  if (input.value === "gap_partner" && input.partnerCompanyId) {
    const [partner] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(and(eq(companies.id, input.partnerCompanyId), eq(companies.organizationId, organizationId)))
      .limit(1);
    if (!partner) return { ok: false, error: "Partner company not found." };
    partnerCompanyId = partner.id;
  }

  const answer: CapabilityAnswer = {
    value: input.value,
    evidence,
    partnerCompanyId,
    percent: input.value === "partial" ? clampPartialPercent(input.percent) : null,
    updatedAt: new Date().toISOString(),
    updatedByUserId: actor.id,
  };
  const answers = { ...row.answers, [input.questionId]: answer };
  // The person's answer replaces the suggestion, confirmed or not.
  const suggestions = { ...row.suggestions };
  delete suggestions[input.questionId];
  await db
    .update(opportunityCapabilityMatrices)
    .set({ answers, suggestions, updatedAt: new Date() })
    .where(
      and(
        eq(opportunityCapabilityMatrices.id, row.id),
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
      ),
    );

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.answer",
    resourceType: "opportunity",
    resourceId: input.opportunityId,
    metadata: { questionId: input.questionId, value: input.value, percent: answer.percent, partnerCompanyId, fromSuggestion: !!input.fromSuggestion },
  });
  await refreshEvaluationFromMatrix(organizationId, input.opportunityId, { userId: actor.id, email: actor.email });
  revalidateMatrix(input.opportunityId);
  return { ok: true };
}

export async function updateCapabilityQuestionAction(input: {
  opportunityId: string;
  questionId: string;
  text: string;
}): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const text = input.text.trim().slice(0, CAPABILITY_QUESTION_TEXT_MAX);
  if (text.length < 8) return { ok: false, error: "Write the required capability out." };

  const row = await loadMatrix(input.opportunityId, organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.questions.some((q) => q.id === input.questionId)) return { ok: false, error: "Capability not found." };

  const questions = row.questions.map((q) => (q.id === input.questionId ? { ...q, text } : q));
  await db
    .update(opportunityCapabilityMatrices)
    .set({ questions, updatedAt: new Date() })
    .where(
      and(
        eq(opportunityCapabilityMatrices.id, row.id),
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
      ),
    );
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.edit",
    resourceType: "opportunity",
    resourceId: input.opportunityId,
    metadata: { questionId: input.questionId },
  });
  revalidateMatrix(input.opportunityId);
  return { ok: true };
}

export async function removeCapabilityQuestionAction(input: {
  opportunityId: string;
  questionId: string;
}): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const row = await loadMatrix(input.opportunityId, organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.questions.some((q) => q.id === input.questionId)) return { ok: false, error: "Capability not found." };

  const questions = row.questions.filter((q) => q.id !== input.questionId);
  const answers = { ...row.answers };
  delete answers[input.questionId];
  const suggestions = { ...row.suggestions };
  delete suggestions[input.questionId];
  const rowComments = { ...(row.rowComments ?? {}) };
  delete rowComments[input.questionId];
  await db
    .update(opportunityCapabilityMatrices)
    .set({ questions, answers, suggestions, rowComments, updatedAt: new Date() })
    .where(
      and(
        eq(opportunityCapabilityMatrices.id, row.id),
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
      ),
    );
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.remove",
    resourceType: "opportunity",
    resourceId: input.opportunityId,
    metadata: { questionId: input.questionId },
  });
  await refreshEvaluationFromMatrix(organizationId, input.opportunityId, { userId: actor.id, email: actor.email });
  revalidateMatrix(input.opportunityId);
  return { ok: true };
}

/**
 * Phase C — FORGE suggests answers to the unanswered questions. The
 * solicitation's scored matrix and the carry-over standing answers come
 * first (no AI); one AI call reads past performance and the knowledge
 * base for what those left open. Suggestions replace the earlier set and
 * never touch `answers`. BL-STAB-15 part 2a — it runs in the background:
 * this returns as soon as the job is queued (or joins the running one).
 */
export async function startCapabilitySuggestAction(input: { opportunityId: string }): Promise<StartAiJobResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  try {
    return await startAiJob({ organizationId, actor: { userId: actor.id, email: actor.email }, kind: "capability_suggest", resourceId: opportunityId });
  } catch (err) {
    log.error("[startCapabilitySuggestAction]", "could not start the suggestions", { opportunityId, error: err });
    return { ok: false, error: "The suggestions could not be started just now. Try again." };
  }
}

export async function dismissCapabilitySuggestionAction(input: {
  opportunityId: string;
  questionId: string;
}): Promise<Result> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const row = await loadMatrix(input.opportunityId, organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  if (!row.suggestions[input.questionId]) return { ok: true };

  const suggestions = { ...row.suggestions };
  delete suggestions[input.questionId];
  await db
    .update(opportunityCapabilityMatrices)
    .set({ suggestions, updatedAt: new Date() })
    .where(and(eq(opportunityCapabilityMatrices.id, row.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.capability_questions.dismiss",
    resourceType: "opportunity",
    resourceId: input.opportunityId,
    metadata: { questionId: input.questionId },
  });
  revalidateMatrix(input.opportunityId);
  return { ok: true };
}

/**
 * BL-NAV-LIFECYCLE 2b-2 — Save report: the Matrix Report as it stands now,
 * kept as the next dated version on the opportunity.
 */
export async function saveMatrixReportAction(input: { opportunityId: string }): Promise<{ ok: true; id: string; version: number } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await saveMatrixReport({ organizationId, opportunityId: String(input?.opportunityId ?? ""), actor: { userId: actor.id, email: actor.email } });
  if (res.ok) {
    revalidateMatrix(input.opportunityId);
    revalidatePath(`/opportunities/${input.opportunityId}`);
  }
  return res;
}
