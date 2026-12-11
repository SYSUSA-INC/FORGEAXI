"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import {
  addComplianceItem,
  answerComplianceItem,
  clearComplianceAnswer,
  dismissComplianceSuggestion,
  removeComplianceItem,
  saveComplianceRowComment,
  updateComplianceItem,
  type ComplianceResult,
} from "@/lib/compliance-matrix-store";

/**
 * BL-COMPLIANCE-OPP a2 — the Compliance tab's changes. Each action
 * signs the caller in, takes the organization from the session and
 * hands the work to `compliance-matrix-store.ts`, which scopes and
 * audits it. Build and Suggest answers are the capability matrix's own
 * background jobs: one run fills both matrices.
 */
async function run<T extends { opportunityId: string }>(input: T, work: (ctx: Parameters<typeof answerComplianceItem>[0], input: T) => Promise<ComplianceResult>): Promise<ComplianceResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const opportunityId = String(input?.opportunityId ?? "");
  const res = await work({ organizationId, opportunityId, actor: { userId: actor.id, email: actor.email } }, input);
  if (res.ok) {
    revalidatePath(`/opportunities/${opportunityId}`, "layout");
    // BL-COMPLIANCE-OPP b — an answer can move the opportunity between Evaluate and Decide, and the Command Center counts both.
    revalidatePath("/pipeline/evaluate");
    revalidatePath("/pipeline/decide");
    revalidatePath("/");
  }
  return res;
}

export async function answerComplianceItemAction(input: { opportunityId: string; itemId: string; value: string; note?: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => answerComplianceItem(ctx, { itemId: String(i.itemId ?? ""), value: String(i.value ?? ""), note: i.note }));
}

export async function clearComplianceAnswerAction(input: { opportunityId: string; itemId: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => clearComplianceAnswer(ctx, { itemId: String(i.itemId ?? "") }));
}

export async function dismissComplianceSuggestionAction(input: { opportunityId: string; itemId: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => dismissComplianceSuggestion(ctx, { itemId: String(i.itemId ?? "") }));
}

export async function addComplianceItemAction(input: { opportunityId: string; text: string; kind: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => addComplianceItem(ctx, { text: String(i.text ?? ""), kind: String(i.kind ?? "") }));
}

export async function updateComplianceItemAction(input: { opportunityId: string; itemId: string; text: string; kind: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => updateComplianceItem(ctx, { itemId: String(i.itemId ?? ""), text: String(i.text ?? ""), kind: String(i.kind ?? "") }));
}

export async function removeComplianceItemAction(input: { opportunityId: string; itemId: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => removeComplianceItem(ctx, { itemId: String(i.itemId ?? "") }));
}

export async function saveComplianceRowCommentAction(input: { opportunityId: string; itemId: string; comment: string }): Promise<ComplianceResult> {
  return run(input, (ctx, i) => saveComplianceRowComment(ctx, { itemId: String(i.itemId ?? ""), comment: String(i.comment ?? "") }));
}
