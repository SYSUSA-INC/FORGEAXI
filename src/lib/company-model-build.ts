/**
 * BL-COMPANY-MODEL phase 1a — build the company model's draft: one AI
 * call over the company's evidence, kept as a draft until an org admin
 * approves it. BL-STAB-15 part 5c moved this out of Settings' "Build the
 * model" server action so it runs as a background job
 * (`company_model_build`, `src/lib/ai-jobs-settings.ts`); the work, the
 * writes and the audit entry are unchanged. The click still checks the
 * admin role, the plan and the 5-an-hour limit.
 */
import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { organizationModels } from "@/db/schema";
import { completeStructuredForTenant } from "@/lib/ai";
import { PROMPT_VERSIONS } from "@/lib/ai-prompt-versions";
import { recordAudit } from "@/lib/audit-log";
import { acceptCompanyModel, companyModelBodySchema } from "@/lib/company-model";
import { loadCompanyModelInputs } from "@/lib/company-model-inputs";
import { buildCompanyModelPrompt } from "@/lib/company-model-prompt";
import { log } from "@/lib/log";
import { enforceQuota, ensureFeature, FeatureGateError, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

export type CompanyModelBuildResult = { ok: true; registrationOnly: boolean; capabilities: number } | { ok: false; error: string };

/** The click's limit: five builds an hour per company. */
export const COMPANY_MODEL_BUILDS_PER_HOUR = 5;

export async function buildCompanyModel(input: {
  organizationId: string;
  actor: { userId: string; email: string | null };
  jobId?: string;
}): Promise<CompanyModelBuildResult> {
  const { organizationId } = input;
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return { ok: false, error: err.message };
    throw err;
  }
  try {
    const res = await draftAndStore(input);
    if (!res.ok) await refundQuota(organizationId, "aiRequestsPerMonth");
    return res;
  } catch (err) {
    // A crash gives the request back; the job's second run reserves its own.
    await refundQuota(organizationId, "aiRequestsPerMonth");
    throw err;
  }
}

async function draftAndStore(input: { organizationId: string; actor: { userId: string; email: string | null }; jobId?: string }): Promise<CompanyModelBuildResult> {
  const { organizationId, actor } = input;
  const inputs = await loadCompanyModelInputs(organizationId);
  if (!inputs) return { ok: false, error: "Organization not found." };
  const [existing] = await db.select().from(organizationModels).where(eq(organizationModels.organizationId, organizationId)).limit(1);
  const prompt = buildCompanyModelPrompt({
    ...inputs.prompt,
    approved: existing?.approved ? JSON.stringify(existing.approved, null, 1).slice(0, 8_000) : null,
  });
  // BL-AI-COST part 2 — a monthly limit refuses at the gateway: say why.
  let refused: string | null = null;
  const res = await completeStructuredForTenant({
    organizationId,
    feature: "company_model",
    schema: companyModelBodySchema,
    toolName: "record_company_model",
    toolDescription: "Record the company model: summary, capabilities with evidence ids, NAICS work, customers, differentiators, gaps, partners and keywords.",
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: 4000,
    temperature: 0.2,
    cacheSystem: true,
  }).catch((err: unknown) => {
    if (!(err instanceof QuotaExceededError)) throw err;
    refused = err.message;
    return null;
  });
  if (!res) return { ok: false, error: refused ?? "A monthly AI limit was reached." };
  if (res.stubbed) return { ok: false, error: "AI provider is in stub mode — configure a provider to build the model." };
  if (!res.data) {
    log.warn("[buildCompanyModel]", "structured parse failed", { parseError: res.parseError, viaTool: res.viaTool });
    return { ok: false, error: "AI returned an unexpected format. Try again." };
  }

  const draft = acceptCompanyModel({ parsed: res.data, allowedEvidence: inputs.allowedEvidence, naicsCodes: inputs.naicsCodes });
  const now = new Date();
  const set = { draft, draftSources: inputs.sources, draftGeneratedAt: now, draftModel: res.model, draftPromptVersion: PROMPT_VERSIONS.company_model, draftEditedByUserId: null, updatedAt: now };
  await db
    .insert(organizationModels)
    .values({ organizationId, ...set })
    .onConflictDoUpdate({ target: organizationModels.organizationId, set });
  await recordAudit({
    organizationId,
    actor,
    action: "organization.model.build",
    resourceType: "organization",
    resourceId: organizationId,
    metadata: {
      capabilities: draft.capabilities.length,
      keywords: draft.keywords.length,
      registrationOnly: inputs.sources.registrationOnly,
      sources: { knowledge: inputs.sources.knowledgeEntryIds.length, pastPerformance: inputs.sources.pastPerformanceIds.length, proposals: inputs.sources.proposalIds.length, questionnaires: inputs.sources.questionnaireOpportunityIds.length },
      revision: !!existing?.approved,
      model: res.model,
      ...(input.jobId ? { jobId: input.jobId } : {}),
    },
  });
  return { ok: true, registrationOnly: inputs.sources.registrationOnly, capabilities: draft.capabilities.length };
}

/** The ribbon's line for a finished build (was the panel's notice). */
export function companyModelBuildSummary(res: { registrationOnly: boolean; capabilities: number }): string {
  return res.registrationOnly
    ? "Drafted from the registration alone: add past performance, knowledge entries or an answered capability matrix and rebuild for a grounded model."
    : `Drafted ${res.capabilities} capabilities from the evidence. Correct anything, then approve.`;
}
