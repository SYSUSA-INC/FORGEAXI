"use server";

import { revalidatePath } from "next/cache";
import { PASTE_MAX_CHARS, pasteRefusal } from "@/lib/action-body";
import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { addManualQa, pollSolicitationQa, type QaIngestResult, type QaPollResult, type SolicitationQaView } from "@/lib/solicitation-qa";

export type { QaIngestResult, QaPollResult, SolicitationQaView };

/** Read the SAM.gov notice now for new Q&A attachments. */
export async function pollSolicitationQaAction(solicitationId: string): Promise<QaPollResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const id = String(solicitationId ?? "");
  const res = await pollSolicitationQa({ organizationId, solicitationId: id, actor: { userId: user.id, email: user.email } });
  // A notice SAM.gov doesn't have is stamped checked: show the new date too.
  if (res.ok || res.cls === "not_found") revalidatePath(`/solicitations/${id}`);
  return res;
}

/**
 * BL-STAB-5b — "Suggest changes": what the response should change because
 * of each answer not given a suggestion yet. A background job (one AI
 * request per run); returns at once.
 */
export async function startQaSuggestAction(solicitationId: string): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return startAiJob({ organizationId, actor: { userId: user.id, email: user.email }, kind: "qa_suggest", resourceId: String(solicitationId ?? "") });
}

const QA_PASTE_ADVICE = "Paste the questions and answers in parts.";

/** Paste Q&A received outside SAM.gov. */
export async function addManualQaAction(solicitationId: string, text: string): Promise<QaIngestResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const id = String(solicitationId ?? "");
  const pasted = String(text ?? "");
  // BL-STAB-2f — refused, not cut: answers past the cut were dropped without a word.
  const refusal = pasteRefusal(pasted, PASTE_MAX_CHARS, QA_PASTE_ADVICE);
  if (refusal) return { ok: false, error: refusal };
  const res = await addManualQa({
    organizationId,
    solicitationId: id,
    text: pasted,
    actor: { userId: user.id, email: user.email },
  });
  if (res.ok) revalidatePath(`/solicitations/${id}`);
  return res;
}
