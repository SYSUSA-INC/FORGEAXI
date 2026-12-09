/**
 * Phase 14c — the compliance pre-flight: the AI reads each mapped
 * section's draft and judges every requirement mapped to it. BL-STAB-15
 * part 3d moved it here from the compliance page's server actions so it
 * runs as a background job (`handleProposalPreflight` in
 * `src/lib/ai-jobs-compliance.ts`); `startCompliancePreflightAction`
 * starts it.
 */
import "server-only";

import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  complianceItems,
  proposalSections,
  proposals,
  type ComplianceAIAssessment,
  type ComplianceStatus,
  type TipTapDoc,
} from "@/db/schema";
import { completeStructuredForTenant } from "@/lib/ai";
import {
  buildCompliancePreflightPrompt,
  compliancePreflightResponseSchema,
  type CompliancePreflightItem,
  type CompliancePreflightVerdict,
} from "@/lib/ai-prompts";
import { recordAudit } from "@/lib/audit-log";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  enforceQuota,
  ensureFeature,
  FeatureGateError,
  QuotaExceededError,
  refundQuota,
} from "@/lib/subscription-gates";
import { projectToPlain } from "@/lib/tiptap-doc";
import { log } from "@/lib/log";

export type CompliancePreflightResult =
  | {
      ok: true;
      assessed: number;
      unmapped: number;
      stubbed: boolean;
      provider: string;
      /** BL-AI-COST part 2b — a monthly AI limit stopped the run part-way. */
      limit?: string;
    }
  | { ok: false; error: string };

const PREFLIGHT_VERDICT_STATUSES: Set<ComplianceStatus> = new Set([
  "complete",
  "partial",
  "not_addressed",
  "not_applicable",
]);
const PREFLIGHT_CONFIDENCE: Set<"high" | "medium" | "low"> = new Set([
  "high",
  "medium",
  "low",
]);

/**
 * Run the AI pre-flight against every compliance item that's mapped
 * to a proposal section. Items without a section mapping are
 * skipped — the AI has no draft to read for them, so a verdict
 * would be hallucinated.
 *
 * Batches by section so the same section body isn't shipped per-item.
 * Each AI call returns one verdict per item in that section's group.
 *
 * Idempotent: safe to re-run. Each call overwrites the previous
 * aiAssessment + aiAssessedAt for the items it touches.
 */
export async function runCompliancePreflight(input: {
  organizationId: string;
  proposalId: string;
  actor: { userId: string; email: string | null };
}): Promise<CompliancePreflightResult> {
  const { organizationId, proposalId, actor } = input;
  const [owned] = await db
    .select({ id: proposals.id })
    .from(proposals)
    .where(and(eq(proposals.id, proposalId), eq(proposals.organizationId, organizationId)))
    .limit(1);
  if (!owned) return { ok: false, error: "Proposal not found." };

  // BL-16 Phase B-2 — gate compliance preflight on `complianceMatrix`.
  // The flag covers both the compliance matrix UI (always-visible for
  // now) and this AI-powered preflight assessment.
  //
  // BL-16 Phase B-3b — bump the AI-request counter since preflight
  // makes one or more AI calls.
  try {
    await ensureFeature(organizationId, "complianceMatrix");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  // Rate limit per proposal — pre-flight is expensive (one AI call
  // per section group). 10 runs/hour per proposal is generous for
  // legitimate iteration but stops a stuck client retry loop.
  const limit = await enforceRateLimit({
    key: `preflight:${organizationId}:${proposalId}`,
    limit: 10,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    // BL-16 Phase B-3d — rate-limited before any AI work; refund the slot.
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return {
      ok: false,
      error: `Pre-flight limit (10/hour) reached for this proposal. Retry in ${Math.ceil(limit.retryAfter / 60)} min.`,
    };
  }

  // Pull every mapped item + the section it's mapped to.
  const rows = await db
    .select({
      itemId: complianceItems.id,
      number: complianceItems.number,
      category: complianceItems.category,
      requirementText: complianceItems.requirementText,
      sectionId: complianceItems.proposalSectionId,
      sectionTitle: proposalSections.title,
      sectionKind: proposalSections.kind,
      sectionBodyDoc: proposalSections.bodyDoc,
    })
    .from(complianceItems)
    .innerJoin(
      proposalSections,
      eq(proposalSections.id, complianceItems.proposalSectionId),
    )
    .where(
      and(
        eq(proposalSections.organizationId, organizationId),
        eq(complianceItems.organizationId, organizationId),
        eq(complianceItems.proposalId, proposalId),
        isNotNull(complianceItems.proposalSectionId),
      ),
    );

  // Count items that exist but aren't mapped — surfaced in the result
  // so the UI can prompt the user to map before re-running.
  const [unmappedRow] = await db
    .select({ count: complianceItems.id })
    .from(complianceItems)
    .where(
      and(
        eq(complianceItems.organizationId, organizationId),
        eq(complianceItems.proposalId, proposalId),
        // unmapped if proposalSectionId is null
        // (Drizzle exposes IS NULL via isNull but we already counted
        // mapped above; a single SELECT count(*) works too)
      ),
    );
  void unmappedRow;
  const allCountRows = await db
    .select({ id: complianceItems.id, mapped: complianceItems.proposalSectionId })
    .from(complianceItems)
    .where(and(eq(complianceItems.proposalId, proposalId), eq(complianceItems.organizationId, organizationId)));
  const unmapped = allCountRows.filter((r) => !r.mapped).length;

  if (rows.length === 0) {
    // BL-16 Phase B-3d — no mapped items, so no AI call will run.
    // Refund the upfront slot charge.
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return {
      ok: true,
      assessed: 0,
      unmapped,
      stubbed: false,
      provider: "stub",
    };
  }

  // Group items by section.
  const bySection = new Map<
    string,
    {
      sectionTitle: string;
      sectionKind: string;
      sectionBody: string;
      items: CompliancePreflightItem[];
    }
  >();
  for (const r of rows) {
    if (!r.sectionId) continue;
    const plain = projectToPlain(r.sectionBodyDoc as TipTapDoc | null);
    const group = bySection.get(r.sectionId);
    if (group) {
      group.items.push({
        id: r.itemId,
        number: r.number,
        category: r.category,
        requirementText: r.requirementText,
      });
    } else {
      bySection.set(r.sectionId, {
        sectionTitle: r.sectionTitle,
        sectionKind: r.sectionKind,
        sectionBody: plain,
        items: [
          {
            id: r.itemId,
            number: r.number,
            category: r.category,
            requirementText: r.requirementText,
          },
        ],
      });
    }
  }

  let assessed = 0;
  let stubbed = false;
  let provider = "stub";
  let limitHit: string | null = null;
  const now = new Date();

  for (const group of bySection.values()) {
    const prompt = buildCompliancePreflightPrompt({
      sectionTitle: group.sectionTitle,
      sectionKind: group.sectionKind,
      sectionBody: group.sectionBody,
      items: group.items,
    });

    let verdicts: CompliancePreflightVerdict[] = [];
    try {
      const res = await completeStructuredForTenant({
        organizationId,
        feature: "compliance_preflight",
        schema: compliancePreflightResponseSchema,
        toolName: "record_compliance_verdicts",
        toolDescription:
          "Record one verdict per compliance item: suggested status, confidence, gap and suggestion.",
        system: prompt.system,
        messages: prompt.messages,
        maxTokens: 2000,
        temperature: 0,
      });
      stubbed = stubbed || res.stubbed;
      provider = res.provider;
      if (!res.data) {
        log.warn("[runCompliancePreflight]", "structured parse failed", {
          parseError: res.parseError,
          viaTool: res.viaTool,
          rawSnippet: res.text.slice(0, 240),
        });
        continue;
      }
      verdicts = res.data.verdicts;
    } catch (err) {
      // BL-AI-COST part 2b — a monthly limit refuses every later section
      // too: stop and say so instead of reporting "0 assessed".
      if (err instanceof QuotaExceededError) {
        limitHit = err.message;
        break;
      }
      log.warn("[runCompliancePreflight]", "AI call failed", { error: err });
      continue;
    }

    // Apply each verdict back to its item, sequentially per Neon rule.
    for (const v of verdicts) {
      if (
        !PREFLIGHT_VERDICT_STATUSES.has(v.suggestedStatus) ||
        !PREFLIGHT_CONFIDENCE.has(v.confidence)
      ) {
        continue;
      }
      // Verify the item belongs to this proposal — guard against
      // hallucinated ids that don't match anything.
      const inGroup = group.items.find((it) => it.id === v.itemId);
      if (!inGroup) continue;

      const assessment: ComplianceAIAssessment = {
        suggestedStatus: v.suggestedStatus,
        confidence: v.confidence,
        gap: v.gap.slice(0, 600),
        suggestion: v.suggestion.slice(0, 600),
        model: provider,
      };

      // Concurrent-write guard: only overwrite if the row's previous
      // aiAssessedAt is null or older than 5 seconds. Stops a double-
      // clicked pre-flight run from clobbering an in-flight result and
      // burning tokens on conflicting verdicts.
      const result = await db
        .update(complianceItems)
        .set({
          aiAssessment: assessment,
          aiAssessedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(complianceItems.organizationId, organizationId),
            eq(complianceItems.id, v.itemId),
            eq(complianceItems.proposalId, proposalId),
            sql`(${complianceItems.aiAssessedAt} IS NULL OR ${complianceItems.aiAssessedAt} < now() - interval '5 seconds')`,
          ),
        )
        .returning({ id: complianceItems.id });
      // If the guard prevented the update (concurrent run already won),
      // result is empty — that's fine, we just skip the count.
      if (result.length > 0) assessed += 1;
    }
  }

  // BL-16 Phase B-3d — refund the request slot when the entire preflight
  // produced no assessments (every section's AI call failed or every
  // verdict was rejected). The user got zero value; don't burn the slot.
  // If even one section was assessed, the preflight did real work — keep
  // the charge.
  if (assessed === 0) {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    if (limitHit) return { ok: false, error: limitHit };
  }

  await recordAudit({
    organizationId,
    actor: { userId: actor.userId, email: actor.email },
    action: "proposal.compliance.preflight.run",
    resourceType: "proposal",
    resourceId: proposalId,
    metadata: { assessed, unmapped, stubbed, provider, ...(limitHit ? { stoppedByLimit: true } : {}) },
  });

  return { ok: true, assessed, unmapped, stubbed, provider, ...(limitHit ? { limit: limitHit } : {}) };
}
