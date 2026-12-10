"use server";

import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { type SectionDraftMode } from "@/lib/ai-prompts";

import { runSectionDraft, type SectionDraftResult } from "@/lib/section-draft-run";

export type { SectionDraftResult };

/**
 * Non-streaming section draft. Still the path for A/B comparison
 * (`ab-actions.ts` runs two of these in parallel) and any caller that
 * wants the whole draft in one response. The interactive panel uses the
 * streaming route at /api/ai/draft, which shares `prepareSectionDraft`
 * so the two paths cannot drift (BL-AI-STREAMING).
 */
export async function generateSectionDraftAction(input: {
  sectionId: string;
  mode: SectionDraftMode;
  /** BL-11 A/B: caller-supplied UUID linking the two competing variants. */
  abPairId?: string;
  abVariant?: "a" | "b";
  /**
   * BL-FB-GEN-CITE — require inline citations against Brain sources.
   * BL-AIP-5 — on by default; pass `false` to opt out.
   */
  cite?: boolean;
}): Promise<SectionDraftResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  return runSectionDraft({ ...input, organizationId, userId: user.id });
}
