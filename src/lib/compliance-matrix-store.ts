import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunityComplianceMatrices } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { CAPABILITY_ADDED_MAX, CAPABILITY_QUESTION_TEXT_MAX, CAPABILITY_ROW_COMMENT_MAX } from "@/lib/capability-matrix-types";
import { COMPLIANCE_ANSWER_VALUES, COMPLIANCE_KINDS, COMPLIANCE_NOTE_MAX, type ComplianceAnswer, type ComplianceItem } from "@/lib/compliance-matrix-types";

/**
 * BL-COMPLIANCE-OPP a2 — what a person does on the Compliance tab:
 * answer an item (Can meet / Cannot meet / N/A, with a note) or take the
 * answer off, dismiss a suggestion, add, reword or delete a row, and
 * keep a comment on one. Callers own auth and revalidation; every
 * statement is scoped by the caller's organization, and every change is
 * audited.
 */
type Actor = { userId: string; email?: string | null };
type Ctx = { organizationId: string; opportunityId: string; actor: Actor };
export type ComplianceResult = { ok: true } | { ok: false; error: string };

const NOT_BUILT = "Build the compliance matrix first.";
const NO_ROW = "That row is no longer in the matrix.";

async function load(ctx: Ctx) {
  const [row] = await db
    .select()
    .from(opportunityComplianceMatrices)
    .where(and(eq(opportunityComplianceMatrices.opportunityId, ctx.opportunityId), eq(opportunityComplianceMatrices.organizationId, ctx.organizationId)))
    .limit(1);
  return row ?? null;
}

async function save(ctx: Ctx, id: string, set: Partial<typeof opportunityComplianceMatrices.$inferInsert>, action: string, metadata: Record<string, unknown>): Promise<ComplianceResult> {
  await db
    .update(opportunityComplianceMatrices)
    .set({ ...set, updatedAt: new Date() })
    .where(and(eq(opportunityComplianceMatrices.id, id), eq(opportunityComplianceMatrices.organizationId, ctx.organizationId)));
  await recordAudit({ organizationId: ctx.organizationId, actor: ctx.actor, action: `opportunity.compliance_matrix.${action}`, resourceType: "opportunity", resourceId: ctx.opportunityId, metadata });
  return { ok: true };
}

function without<T>(map: Record<string, T>, id: string): Record<string, T> {
  const out = { ...map };
  delete out[id];
  return out;
}

const oneLine = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** A person's answer; it replaces any suggestion on the row (confirming one is answering with its value). */
export async function answerComplianceItem(ctx: Ctx, input: { itemId: string; value: string; note?: string }): Promise<ComplianceResult> {
  const value = COMPLIANCE_ANSWER_VALUES.find((v) => v === input.value);
  if (!value) return { ok: false, error: "Choose Can meet, Cannot meet or N/A." };
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  if (!row.items.some((i) => i.id === input.itemId)) return { ok: false, error: NO_ROW };
  const answer: ComplianceAnswer = { value, note: String(input.note ?? "").trim().slice(0, COMPLIANCE_NOTE_MAX), updatedAt: new Date().toISOString(), updatedByUserId: ctx.actor.userId };
  const fromSuggestion = row.suggestions[input.itemId]?.value === value;
  return save(ctx, row.id, { answers: { ...row.answers, [input.itemId]: answer }, suggestions: without(row.suggestions, input.itemId) }, "answer", { itemId: input.itemId, value, fromSuggestion });
}

export async function clearComplianceAnswer(ctx: Ctx, input: { itemId: string }): Promise<ComplianceResult> {
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  if (!row.answers[input.itemId]) return { ok: true };
  return save(ctx, row.id, { answers: without(row.answers, input.itemId) }, "clear_answer", { itemId: input.itemId });
}

export async function dismissComplianceSuggestion(ctx: Ctx, input: { itemId: string }): Promise<ComplianceResult> {
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  if (!row.suggestions[input.itemId]) return { ok: true };
  return save(ctx, row.id, { suggestions: without(row.suggestions, input.itemId) }, "dismiss_suggestion", { itemId: input.itemId, value: row.suggestions[input.itemId]!.value });
}

/** A row a person adds by hand; a rebuild keeps it. */
export async function addComplianceItem(ctx: Ctx, input: { text: string; kind: string }): Promise<ComplianceResult> {
  const text = oneLine(input.text, CAPABILITY_QUESTION_TEXT_MAX);
  if (text.length < 8) return { ok: false, error: "Write the compliance item out (at least 8 characters)." };
  const kind = COMPLIANCE_KINDS.find((k) => k === input.kind) ?? "document";
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  if (row.items.filter((i) => i.added).length >= CAPABILITY_ADDED_MAX) return { ok: false, error: `A matrix takes at most ${CAPABILITY_ADDED_MAX} rows added by hand.` };
  if (row.items.some((i) => i.text.trim().toLowerCase() === text.toLowerCase())) return { ok: false, error: "The matrix already has a row with that wording." };
  const item: ComplianceItem = { id: `u${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, text, kind, refs: [], quote: "", origin: "ai", added: true };
  return save(ctx, row.id, { items: [...row.items, item] }, "add", { itemId: item.id, kind });
}

/** Reword a row or change its kind. Its answer stays: the person editing can see it beside the row. */
export async function updateComplianceItem(ctx: Ctx, input: { itemId: string; text: string; kind: string }): Promise<ComplianceResult> {
  const text = oneLine(input.text, CAPABILITY_QUESTION_TEXT_MAX);
  if (text.length < 8) return { ok: false, error: "Write the compliance item out (at least 8 characters)." };
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  const item = row.items.find((i) => i.id === input.itemId);
  if (!item) return { ok: false, error: NO_ROW };
  if (item.origin === "standing") return { ok: false, error: "A standing row is on every matrix and cannot be reworded; answer it N/A if it does not apply." };
  if (row.items.some((i) => i.id !== item.id && i.text.trim().toLowerCase() === text.toLowerCase())) return { ok: false, error: "The matrix already has a row with that wording." };
  const kind = COMPLIANCE_KINDS.find((k) => k === input.kind) ?? item.kind;
  return save(ctx, row.id, { items: row.items.map((i) => (i.id === item.id ? { ...i, text, kind } : i)) }, "edit", { itemId: item.id, kind, from: item.text.slice(0, 200) });
}

/** Delete a row with everything recorded on it. A standing row stays (answer it N/A). */
export async function removeComplianceItem(ctx: Ctx, input: { itemId: string }): Promise<ComplianceResult> {
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  const item = row.items.find((i) => i.id === input.itemId);
  if (!item) return { ok: true };
  if (item.origin === "standing") return { ok: false, error: "A standing row is on every matrix and cannot be deleted; answer it N/A if it does not apply." };
  return save(
    ctx,
    row.id,
    { items: row.items.filter((i) => i.id !== item.id), answers: without(row.answers, item.id), suggestions: without(row.suggestions, item.id), finalAnswers: without(row.finalAnswers, item.id), rowComments: without(row.rowComments, item.id) },
    "remove",
    { itemId: item.id, text: item.text.slice(0, 200), kind: item.kind, hadAnswer: row.answers[item.id]?.value ?? null },
  );
}

/** One note per row; an empty note removes it. */
export async function saveComplianceRowComment(ctx: Ctx, input: { itemId: string; comment: string }): Promise<ComplianceResult> {
  const comment = String(input.comment ?? "").trim().slice(0, CAPABILITY_ROW_COMMENT_MAX);
  const row = await load(ctx);
  if (!row) return { ok: false, error: NOT_BUILT };
  if (!row.items.some((i) => i.id === input.itemId)) return { ok: false, error: NO_ROW };
  if ((row.rowComments[input.itemId] ?? "") === comment) return { ok: true };
  return save(ctx, row.id, { rowComments: comment ? { ...row.rowComments, [input.itemId]: comment } : without(row.rowComments, input.itemId) }, "comment", { itemId: input.itemId, length: comment.length });
}
