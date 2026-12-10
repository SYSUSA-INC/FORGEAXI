/**
 * BL-STAB-15 part 5c — Settings' long AI buttons as background jobs
 * (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1): "Build the
 * model" on Settings → Company model and "Run eval" on Settings → AI
 * Engine. Each handler does what the button's server action did (the
 * same AI calls, writes, refunds and audit entry) and returns the
 * ribbon's words and link. `src/lib/ai-jobs.ts` starts them.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { getAIProviderStatus, runAsAiUser } from "@/lib/ai";
import { aiJobHref, isAiJobKind } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { buildCompanyModel, companyModelBuildSummary } from "@/lib/company-model-build";
import { runGoldenEval } from "@/lib/golden-eval";
import { JobPermanentError } from "@/lib/jobs";
import { enforceQuota, ensureFeature, FeatureGateError, getCurrentTier, getCurrentUsage, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

/** Golden eval: cases per run, as the button asks (each case is a draft and a judgement). */
export const GOLDEN_EVAL_CASES = 3;

export async function handleSettingsJob(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const kind = job.kind;
  if (!isAiJobKind(kind)) throw new JobPermanentError("Unknown job.");
  const actor = await jobActor(job);
  const organizationId = job.organizationId;
  const href = aiJobHref(kind, job.resourceId);

  switch (kind) {
    case "company_model_build": {
      const res = await runAsAiUser(actor.userId, () => buildCompanyModel({ organizationId, actor, jobId: job.id })).catch(asJobError);
      if (!res.ok) throw new JobPermanentError(res.error);
      revalidate(["/settings/company-model"]);
      return { message: companyModelBuildSummary(res), href };
    }
    case "golden_eval": {
      const payload = (job.payload ?? {}) as { cases?: unknown; model?: unknown };
      const cases = Math.max(1, Math.min(5, Math.floor(Number(payload.cases) || GOLDEN_EVAL_CASES)));
      const model = typeof payload.model === "string" && payload.model ? payload.model : undefined;
      const res = await runAsAiUser(actor.userId, () => runGoldenEvalMetered({ organizationId, actor, cases, model })).catch(asJobError);
      if (!res.ok) throw new JobPermanentError(res.error);
      revalidate(["/settings/ai-engine"]);
      const pct = `${Math.round(res.meanScore * 100)}%`;
      return {
        message: `Run recorded: ${res.caseCount} case${res.caseCount === 1 ? "" : "s"}, mean ${pct}${res.stubbed ? " (stub provider — not meaningful)" : ""}.`,
        href,
      };
    }
    default:
      throw new JobPermanentError("Unknown job.");
  }
}

/**
 * The eval reserves two requests a case (a draft and a judgement) before
 * it runs and gives back what never reached the model, as the button
 * did; a refusal or a crash gives every reservation back.
 */
export async function runGoldenEvalMetered(input: {
  organizationId: string;
  actor: { userId: string; email: string | null };
  cases: number;
  model?: string;
}): Promise<{ ok: true; runId: string; caseCount: number; meanScore: number; stubbed: boolean } | { ok: false; error: string }> {
  const { organizationId } = input;
  let reserved = 0;
  const refund = async (from: number) => {
    for (let i = from; i < reserved; i++) await refundQuota(organizationId, "aiRequestsPerMonth");
  };
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    for (let i = 0; i < input.cases * 2; i++) {
      await enforceQuota(organizationId, "aiRequestsPerMonth");
      reserved += 1;
    }
  } catch (err) {
    await refund(0);
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return { ok: false, error: err.message };
    throw err;
  }
  try {
    const res = await runGoldenEval({ organizationId, actor: input.actor, maxCases: input.cases, model: input.model });
    if (!res.ok) {
      await refund(0);
      return res;
    }
    // Drafts and judgements that never reached the model give their slot back.
    await refund(res.run.caseCount + res.judged);
    return { ok: true, runId: res.run.id, caseCount: res.run.caseCount, meanScore: res.run.meanScore, stubbed: res.run.stubbed };
  } catch (err) {
    await refund(0);
    throw err;
  }
}

/**
 * The click's check for "Run eval": the plan, and room in the monthly
 * allowance for every request the run reserves, so a refusal still shows
 * at once in the words the button used. Stub mode spends nothing.
 */
export async function goldenEvalRoom(organizationId: string, cases: number): Promise<string | null> {
  if (getAIProviderStatus().active.name === "stub") return null;
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    const tier = await getCurrentTier(organizationId);
    const limit = tier?.effectiveQuotas.aiRequestsPerMonth ?? 0;
    if (tier && limit > 0) {
      const used = await getCurrentUsage(organizationId, "aiRequestsPerMonth");
      if (used + cases * 2 > limit) throw new QuotaExceededError("aiRequestsPerMonth", limit, used, tier.tierName);
    }
    return null;
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return err.message;
    throw err;
  }
}
