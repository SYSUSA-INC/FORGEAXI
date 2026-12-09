"use server";

import { revalidatePath } from "next/cache";
import { requireAuth, requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { setAiBudget, setAiCaps, setAiFeatureRouting, setPrepareAhead, type AiControlResult } from "@/lib/ai-engine-control";
import type { AiModelClass } from "@/lib/ai-routing";
import { setResearchSettings } from "@/lib/research-store";
import { loadResourceJob, startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { GOLDEN_EVAL_CASES, goldenEvalRoom } from "@/lib/ai-jobs-settings";
import { runRetrievalEval } from "@/lib/retrieval-eval";
import { recordAudit } from "@/lib/audit-log";
import { rateGoldenDraft } from "@/lib/eval-ratings";
import { cleanModelChoice } from "@/lib/model-choice";
import type { JudgeScores } from "@/lib/draft-judge-logic";
import { log } from "@/lib/log";

/**
 * BL-AIP-7c — route one AI feature to a model class (or back to the tier
 * default). Org admins only; the lib refuses a platform-pinned model.
 */
export async function setAiFeatureRoutingAction(
  feature: string,
  value: "default" | AiModelClass,
): Promise<AiControlResult> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  const res = await setAiFeatureRouting({
    organizationId,
    feature,
    value,
    actor: { userId: actor.id, email: actor.email },
  });
  if (res.ok) revalidatePath("/settings/ai-engine");
  return res;
}

/**
 * BL-AIP-7c — set the organization's own monthly AI ceiling. Blank or a
 * value at or above the tier cap means the tier cap applies. Org admins
 * only.
 */
export async function setAiBudgetAction(input: {
  tokensPerMonth: number | null;
  requestsPerMonth: number | null;
}): Promise<AiControlResult> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  const res = await setAiBudget({
    organizationId,
    budget: {
      tokensPerMonth: input.tokensPerMonth ?? undefined,
      requestsPerMonth: input.requestsPerMonth ?? undefined,
    },
    actor: { userId: actor.id, email: actor.email },
  });
  if (res.ok) revalidatePath("/settings/ai-engine");
  return res.ok ? { ok: true } : res;
}

/**
 * BL-AI-COST part 2 — the organization's monthly request caps: one for
 * everyone, per person and per AI feature. Blank (null) means no cap.
 * Org admins only; each changed cap is audited by the lib.
 */
export async function setAiCapsAction(input: {
  everyone: number | null;
  people: Record<string, number | null>;
  features: Record<string, number | null>;
}): Promise<AiControlResult> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  const res = await setAiCaps({
    organizationId,
    caps: { everyone: input.everyone, people: input.people, features: input.features },
    actor: { userId: actor.id, email: actor.email },
  });
  if (res.ok) revalidatePath("/settings/ai-engine");
  return res.ok ? { ok: true } : res;
}

/**
 * BL-NAV-LIFECYCLE 5b — the "AI and Search" settings: the web research
 * switch, the allowed and blocked domains and the organization's own
 * monthly search cap. Org admins only; audited by the lib.
 */
export async function setResearchSettingsAction(input: {
  enabled: boolean;
  allowedDomains: string;
  blockedDomains: string;
  monthlyCap: number | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  const res = await setResearchSettings({
    organizationId,
    input: {
      enabled: input.enabled === true,
      allowedDomains: input.allowedDomains,
      blockedDomains: input.blockedDomains,
      monthlyCap: input.monthlyCap,
    },
    actor: { userId: actor.id, email: actor.email },
  });
  if (!res.ok) return res;
  revalidatePath("/settings/ai-engine");
  return { ok: true };
}

/** BL-NEXT-ACTION 5c — the Prepare ahead switch. Org admins only. */
export async function setPrepareAheadAction(input: { enabled: boolean }): Promise<AiControlResult> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  const res = await setPrepareAhead({ organizationId, enabled: input.enabled === true, actor: { userId: actor.id, email: actor.email } });
  if (res.ok) revalidatePath("/settings/ai-engine");
  return res;
}

/**
 * BL-AIP-5b — re-draft up to three won sections and score them against
 * the text that won. BL-STAB-15 part 5c — it runs as a background job
 * (`golden_eval`, the work in `src/lib/ai-jobs-settings.ts`): this checks
 * the admin role, the model choice and room for every request the run
 * reserves, and returns as soon as the job is queued. Org admins only.
 */
export async function startGoldenEvalAction(candidateModel?: string): Promise<StartAiJobResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  await requireOrgAdmin(organizationId);
  const model = cleanModelChoice(candidateModel);
  if (model === null) return { ok: false, error: "That is not a model id." };
  try {
    const open = await loadResourceJob({ organizationId, userId: actor.id, kind: "golden_eval", resourceId: organizationId });
    if (open?.open) return { ok: true, job: open, reused: true };
    const refused = await goldenEvalRoom(organizationId, GOLDEN_EVAL_CASES);
    if (refused) return { ok: false, error: refused };
    return await startAiJob({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      kind: "golden_eval",
      resourceId: organizationId,
      options: { cases: GOLDEN_EVAL_CASES, ...(model ? { model } : {}) },
    });
  } catch (err) {
    log.error("[startGoldenEvalAction]", "could not start", { error: err });
    return { ok: false, error: "It could not be started just now. Try again." };
  }
}

/**
 * BL-AIX Phase 1h-1 — run the Brain retrieval eval for this org: search
 * for sections of its own won proposals the way the drafter does and
 * score whether their winning text comes back. Org admins only. No model
 * call: one query embedding per search, metered like any search.
 */
/** BL-STAB-15 part 5a — what the retrieval check answers (`POST /api/settings/retrieval-eval`). */
export type RetrievalEvalResult = { ok: true; runId: string; caseCount: number } | { ok: false; error: string };

export async function runRetrievalEvalAction(): Promise<RetrievalEvalResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  await requireOrgAdmin(organizationId);
  try {
    const res = await runRetrievalEval({ organizationId, actor: { userId: actor.id, email: actor.email } });
    if (!res.ok) return res;
    revalidatePath("/settings/ai-engine");
    return { ok: true, runId: res.run.id, caseCount: res.run.caseCount };
  } catch (err) {
    log.error("[runRetrievalEvalAction]", "error", { error: err });
    return { ok: false, error: err instanceof Error ? err.message : "Retrieval eval failed." };
  }
}

/**
 * BL-AIX Phase 1h-2 — an expert rates one golden-eval draft on the
 * judge's rubric; the judge is trusted once enough ratings agree with
 * it. Any member of the organization may rate; the run must be its own.
 */
export async function rateGoldenDraftAction(input: {
  runId: string;
  sectionId: string;
  scores: Partial<JudgeScores>;
  note: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await rateGoldenDraft({ organizationId, raterUserId: actor.id, ...input });
  if (!res.ok) return res;
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "ai.eval.rate",
    resourceType: "ai_eval_run",
    resourceId: input.runId,
    metadata: { sectionId: input.sectionId, overall: input.scores.overall },
  });
  revalidatePath("/settings/ai-engine");
  return { ok: true };
}
