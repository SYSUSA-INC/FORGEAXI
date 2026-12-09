"use server";

import { and, avg, count, eq, isNotNull, ne } from "drizzle-orm";
import { REVIEW_COLORS } from "@/lib/review-types";
import { loadDraftRetention, type DraftRetention } from "@/lib/draft-learning";
import { reviewerDecisionStats, type ReviewerDecisionStat } from "@/lib/draft-learning-logic";
import { db } from "@/db";
import { proposalSections, proposals, sectionChangeDecisions, sectionDraftSignals } from "@/db/schema";
import { listStyleNotes, type StoredStyleNote } from "@/lib/style-note";
import { aiSuggestionAcceptance } from "@/lib/ai-acceptance";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { FORGE_AI_AUTHOR } from "@/lib/tracked-diff";

// BL-11 — per-proposal AI draft quality stats.
// Groups resolved signals by section_kind and computes the average
// accepted fraction (how much of each AI draft the user retained).
// BL-9 Slice 7 — plus the track-changes decisions recorded for the
// proposal, so the panel shows how the team resolves suggestions.

export type DraftKindStat = {
  sectionKind: string;
  draftCount: number;
  avgAcceptedFraction: number | null;
};

export type EditDecisionStats = {
  total: number;
  /** Accepted insertions ÷ resolved insertions, human suggestions only; null with none. */
  insertAcceptRate: number | null;
  /** Accepted deletions ÷ resolved deletions, human suggestions only; null with none. */
  deleteAcceptRate: number | null;
  /** BL-AIX Phase 0b — FORGE AI suggestions decided, and the word-weighted share accepted. */
  aiDecisions: number;
  aiAcceptRate: number | null;
};

export type DraftInsights = {
  kindStats: DraftKindStat[];
  totalDrafts: number;
  resolvedDrafts: number;
  overallAvgFraction: number | null;
  abComparisonCount: number;
  abVariantBWinRate: number | null;
  editDecisions: EditDecisionStats;
  /** BL-NAV-LIFECYCLE 5d — the share of the AI's first drafts still in the text at each review, and now. */
  retention: DraftRetention;
  /** BL-NAV-LIFECYCLE 5d — what happened to the colour-team reviewers' suggestions, per colour. */
  reviewerDecisions: ReviewerDecisionStat[];
  /** BL-NAV-LIFECYCLE 5d-2 — the organization's style notes for the kinds of section this proposal has. */
  styleNotes: StoredStyleNote[];
};

export async function getDraftInsightsAction(
  proposalId: string,
): Promise<{ ok: true; data: DraftInsights } | { ok: false; error: string }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  try {
    // Per-kind stats (only resolved rows so the fraction is meaningful)
    const kindRows = await db
      .select({
        sectionKind: sectionDraftSignals.sectionKind,
        draftCount: count(sectionDraftSignals.id),
        avgAcceptedFraction: avg(sectionDraftSignals.acceptedFraction),
      })
      .from(sectionDraftSignals)
      .where(
        and(
          eq(sectionDraftSignals.proposalId, proposalId),
          eq(sectionDraftSignals.organizationId, organizationId),
          isNotNull(sectionDraftSignals.acceptedFraction),
          // exclude draft_alt rows from per-kind stats (they are A/B artefacts)
          ne(sectionDraftSignals.mode, "draft_alt"),
          // stub-mode drafts measure nothing
          eq(sectionDraftSignals.stubbed, false),
        ),
      )
      .groupBy(sectionDraftSignals.sectionKind);

    const [totals] = await db
      .select({
        total: count(sectionDraftSignals.id),
        resolved: count(sectionDraftSignals.resolvedAt),
        overallAvg: avg(sectionDraftSignals.acceptedFraction),
      })
      .from(sectionDraftSignals)
      .where(
        and(
          eq(sectionDraftSignals.proposalId, proposalId),
          eq(sectionDraftSignals.organizationId, organizationId),
          ne(sectionDraftSignals.mode, "draft_alt"),
          eq(sectionDraftSignals.stubbed, false),
        ),
      );

    // A/B stats: count distinct ab_pair_ids + how often variant B won
    const abRows = await db
      .select({
        abVariant: sectionDraftSignals.abVariant,
        wins: count(sectionDraftSignals.id),
      })
      .from(sectionDraftSignals)
      .where(
        and(
          eq(sectionDraftSignals.proposalId, proposalId),
          eq(sectionDraftSignals.organizationId, organizationId),
          isNotNull(sectionDraftSignals.abPairId),
          eq(sectionDraftSignals.selected, true),
        ),
      )
      .groupBy(sectionDraftSignals.abVariant);

    const abAWins = abRows.find((r) => r.abVariant === "a")?.wins ?? 0;
    const abBWins = abRows.find((r) => r.abVariant === "b")?.wins ?? 0;
    const abTotal = Number(abAWins) + Number(abBWins);
    const abComparisonCount = abTotal;
    const abVariantBWinRate =
      abTotal > 0 ? Number(abBWins) / abTotal : null;

    // BL-9 Slice 7 — track-changes decisions, grouped by (type, decision),
    // human suggestions only; BL-AIX Phase 0b — FORGE AI's are judged apart.
    const decisionRows = await db
      .select({
        changeType: sectionChangeDecisions.changeType,
        decision: sectionChangeDecisions.decision,
        n: count(sectionChangeDecisions.id),
      })
      .from(sectionChangeDecisions)
      .where(
        and(
          eq(sectionChangeDecisions.proposalId, proposalId),
          eq(sectionChangeDecisions.organizationId, organizationId),
          ne(sectionChangeDecisions.authorUserId, FORGE_AI_AUTHOR.id),
        ),
      )
      .groupBy(sectionChangeDecisions.changeType, sectionChangeDecisions.decision);
    const aiRows = await db
      .select({
        decision: sectionChangeDecisions.decision,
        bulk: sectionChangeDecisions.bulk,
        wordCount: sectionChangeDecisions.wordCount,
      })
      .from(sectionChangeDecisions)
      .where(
        and(
          eq(sectionChangeDecisions.proposalId, proposalId),
          eq(sectionChangeDecisions.organizationId, organizationId),
          eq(sectionChangeDecisions.authorUserId, FORGE_AI_AUTHOR.id),
          eq(sectionChangeDecisions.changeType, "insert"),
        ),
      );
    const ai = aiSuggestionAcceptance(
      aiRows.map((r) => ({ decision: r.decision === "accept" ? "accept" : "reject", bulk: r.bulk, wordCount: r.wordCount })),
    );
    // BL-NAV-LIFECYCLE 5d — reviewers' suggestions, by the colour of the round they came from.
    const reviewerRows = await db
      .select({
        reviewColor: sectionChangeDecisions.reviewColor,
        decision: sectionChangeDecisions.decision,
        n: count(sectionChangeDecisions.id),
      })
      .from(sectionChangeDecisions)
      .where(
        and(
          eq(sectionChangeDecisions.proposalId, proposalId),
          eq(sectionChangeDecisions.organizationId, organizationId),
          isNotNull(sectionChangeDecisions.reviewColor),
        ),
      )
      .groupBy(sectionChangeDecisions.reviewColor, sectionChangeDecisions.decision);
    const reviewerDecisions = reviewerDecisionStats(
      reviewerRows.map((r) => ({ reviewColor: r.reviewColor ?? "", decision: r.decision, n: Number(r.n) })),
      REVIEW_COLORS.map((c) => c.key),
    );
    const retention = await loadDraftRetention({ organizationId, proposalId });

    // BL-NAV-LIFECYCLE 5d-2 — the style notes for this proposal's section kinds.
    const sectionKindRows = await db
      .selectDistinct({ kind: proposalSections.kind })
      .from(proposalSections)
      .innerJoin(proposals, eq(proposals.id, proposalSections.proposalId))
      .where(and(eq(proposalSections.organizationId, organizationId), eq(proposalSections.proposalId, proposalId), eq(proposals.organizationId, organizationId)));
    const styleNotes = await listStyleNotes({ organizationId, sectionKinds: sectionKindRows.map((r) => r.kind) });

    const tally = (type: string, decision: string) =>
      Number(decisionRows.find((r) => r.changeType === type && r.decision === decision)?.n ?? 0);
    const insertsTotal = tally("insert", "accept") + tally("insert", "reject");
    const deletesTotal = tally("delete", "accept") + tally("delete", "reject");
    const editDecisions: EditDecisionStats = {
      total: insertsTotal + deletesTotal,
      insertAcceptRate: insertsTotal > 0 ? tally("insert", "accept") / insertsTotal : null,
      deleteAcceptRate: deletesTotal > 0 ? tally("delete", "accept") / deletesTotal : null,
      aiDecisions: ai?.decided ?? 0,
      aiAcceptRate: ai?.rate ?? null,
    };

    return {
      ok: true,
      data: {
        kindStats: kindRows.map((r) => ({
          sectionKind: r.sectionKind,
          draftCount: Number(r.draftCount),
          avgAcceptedFraction:
            r.avgAcceptedFraction != null
              ? Number(r.avgAcceptedFraction)
              : null,
        })),
        totalDrafts: Number(totals?.total ?? 0),
        resolvedDrafts: Number(totals?.resolved ?? 0),
        overallAvgFraction:
          totals?.overallAvg != null ? Number(totals.overallAvg) : null,
        abComparisonCount,
        abVariantBWinRate,
        editDecisions,
        retention,
        reviewerDecisions,
        styleNotes,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load insights.",
    };
  }
}
