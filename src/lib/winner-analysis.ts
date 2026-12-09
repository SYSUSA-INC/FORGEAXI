import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  opportunities,
  proposalDebriefs,
  proposalOutcomes,
  proposalSections,
  proposalWinnerAnalyses,
  proposals,
  type TipTapDoc,
} from "@/db/schema";
import { completeStructuredForTenant } from "@/lib/ai";
import {
  buildWinnerAnalysisPrompt,
  winnerAnalysisSchema,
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
import { searchAwardsByRecipientName } from "@/lib/usaspending";
import { log } from "@/lib/log";

export type WinnerAnalysisRow = {
  competitorName: string;
  winnerProfileSummary: string;
  gapsWeHad: string;
  ourStrengthsUnrecognized: string;
  recommendations: string;
  sourceUsaspending: NonNullable<
    typeof proposalWinnerAnalyses.$inferSelect.sourceUsaspending
  >;
  model: string;
  stubbed: boolean;
  updatedAt: string;
};

export type GetWinnerAnalysisResult =
  | { ok: true; analysis: WinnerAnalysisRow | null }
  | { ok: false; error: string };

export async function getWinnerAnalysis(
  organizationId: string,
  proposalId: string,
): Promise<GetWinnerAnalysisResult> {
  const [row] = await db
    .select()
    .from(proposalWinnerAnalyses)
    .where(
      and(
        eq(proposalWinnerAnalyses.proposalId, proposalId),
        eq(proposalWinnerAnalyses.organizationId, organizationId),
      ),
    )
    .limit(1);
  return {
    ok: true,
    analysis: row
      ? {
          competitorName: row.competitorName,
          winnerProfileSummary: row.winnerProfileSummary,
          gapsWeHad: row.gapsWeHad,
          ourStrengthsUnrecognized: row.ourStrengthsUnrecognized,
          recommendations: row.recommendations,
          sourceUsaspending: row.sourceUsaspending ?? [],
          model: row.model,
          stubbed: row.stubbed,
          updatedAt: row.updatedAt.toISOString(),
        }
      : null,
  };
}

export type RunWinnerAnalysisResult =
  | {
      ok: true;
      analysis: WinnerAnalysisRow;
      competitorAwardsFound: number;
    }
  | { ok: false; error: string };

/**
 * Phase 14f — proposal-vs-winner analysis.
 *
 * Pre-conditions: proposal outcome must be 'lost' or 'no_bid' (the
 * 'who won' question only makes sense post-loss) AND
 * awardedToCompetitor must be set on the outcome row.
 *
 * Flow:
 *   1. Load proposal + outcome + optional debrief.
 *   2. Pull our submitted section bodies, project to plain text.
 *   3. Search USAspending for the competitor's recent awards.
 *   4. Send everything to the AI with the WINNER_ANALYSIS prompt.
 *   5. Validate JSON, write the analysis row (UPSERT).
 *
 * Idempotent — re-runs UPDATE the existing row.
 */
export async function runWinnerAnalysis(input: {
  organizationId: string;
  proposalId: string;
  actor: { userId: string; email: string | null };
}): Promise<RunWinnerAnalysisResult> {
  const { organizationId, proposalId, actor } = input;

  // BL-TENANT-AUDIT 2026-12 part 2b (L-104): the proposal is checked to be
  // this organization's before any gate, quota or limit is spent, and the
  // limit is keyed by the organization as well as the proposal.
  // Verify ownership + load proposal + opportunity context.
  const [propRow] = await db
    .select({
      proposal: proposals,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
      naicsCode: opportunities.naicsCode,
      setAside: opportunities.setAside,
    })
    .from(proposals)
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposals.id, proposalId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!propRow) return { ok: false, error: "Proposal not found." };

  // BL-16 Phase B-1 — tier feature gate. Throws FeatureGateError when
  // the tenant's effective `winnerAnalysis` flag is false. Existing
  // tenants are on Platinum (all features on) per the Phase A backfill,
  // so this is preserved-behavior for current users; new tenants on
  // Bronze (winnerAnalysis: false) get a clean error message.
  //
  // BL-16 Phase B-3b — also bump the AI-request counter for this
  // month. Counts every attempt (failed AI calls still bump);
  // refunds are a future enhancement if needed.
  try {
    await ensureFeature(organizationId, "winnerAnalysis");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  // Rate limit: winner analysis is expensive (USAspending fetch + AI).
  // 5 runs/hour per proposal is plenty for normal iteration.
  const limit = await enforceRateLimit({
    key: `winner-analysis:${organizationId}:${proposalId}`,
    limit: 5,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    // BL-16 Phase B-3d — rate-limited before any AI work; refund the slot.
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return {
      ok: false,
      error: `Winner analysis limit (5/hour) reached for this proposal. Retry in ${Math.ceil(limit.retryAfter / 60)} min.`,
    };
  }

  const [outcome] = await db
    .select()
    .from(proposalOutcomes)
    .where(and(eq(proposalOutcomes.proposalId, proposalId), eq(proposalOutcomes.organizationId, organizationId)))
    .limit(1);
  if (!outcome) {
    return {
      ok: false,
      error:
        "Record an outcome first — winner analysis requires the loss to be on file.",
    };
  }
  if (outcome.outcomeType !== "lost") {
    return {
      ok: false,
      error: "Winner analysis only runs on lost proposals.",
    };
  }
  const competitorName = (outcome.awardedToCompetitor ?? "").trim();
  if (!competitorName) {
    return {
      ok: false,
      error:
        "Set 'Awarded to' on the outcome (the winning competitor's name) before running.",
    };
  }

  // Optional debrief.
  const [debrief] = await db
    .select()
    .from(proposalDebriefs)
    .where(and(eq(proposalDebriefs.proposalId, proposalId), eq(proposalDebriefs.organizationId, organizationId)))
    .limit(1);

  // Our submission summary — section title + first 800 chars of plain
  // body, in section order.
  const sections = await db
    .select({
      title: proposalSections.title,
      kind: proposalSections.kind,
      ordering: proposalSections.ordering,
      bodyDoc: proposalSections.bodyDoc,
      content: proposalSections.content,
    })
    .from(proposalSections)
    .where(and(eq(proposalSections.proposalId, proposalId), eq(proposalSections.organizationId, organizationId)))
    .orderBy(asc(proposalSections.ordering));

  const ourSubmissionSummary = sections
    .map((s) => {
      const plain = (
        projectToPlain(s.bodyDoc as TipTapDoc | null) ||
        s.content ||
        ""
      ).slice(0, 800);
      return `## ${s.ordering}. ${s.title} (${s.kind})\n${plain || "(empty)"}`;
    })
    .join("\n\n")
    .slice(0, 12000);

  // Pull USAspending profile for the competitor. Best effort — no
  // matches still produces a usable analysis.
  let competitorAwards: NonNullable<
    typeof proposalWinnerAnalyses.$inferSelect.sourceUsaspending
  > = [];
  try {
    const r = await searchAwardsByRecipientName(competitorName, {
      limit: 8,
      includeIdv: true,
    });
    if (r.ok) {
      competitorAwards = r.awards.slice(0, 8).map((a) => ({
        piid: a.awardId,
        agency:
          a.awardingSubAgency || a.awardingAgency || "(unknown agency)",
        value: a.amount > 0 ? `$${Math.round(a.amount).toLocaleString()}` : "",
        periodStart: a.startDate ?? "",
        periodEnd: a.endDate ?? "",
        description: (a.description ?? "").slice(0, 600),
      }));
    }
  } catch (err) {
    log.warn("[winner-analysis]", "usaspending failed", { error: err });
  }

  // AI call.
  const prompt = buildWinnerAnalysisPrompt({
    proposalTitle: propRow.proposal.title,
    agency: propRow.agency ?? "",
    solicitationNumber: propRow.solicitationNumber ?? "",
    naicsCode: propRow.naicsCode ?? "",
    setAside: propRow.setAside ?? "",
    ourSubmissionSummary,
    outcome: {
      awardValue: outcome.awardValue ?? "",
      decisionDate: outcome.decisionDate
        ? outcome.decisionDate.toISOString().slice(0, 10)
        : "",
      summary: outcome.summary ?? "",
      lessonsLearned: outcome.lessonsLearned ?? "",
      awardedToCompetitor: competitorName,
    },
    debrief: debrief
      ? {
          strengths: debrief.strengths ?? "",
          weaknesses: debrief.weaknesses ?? "",
          improvements: debrief.improvements ?? "",
          pastPerformanceCitation: debrief.pastPerformanceCitation ?? "",
          notes: debrief.notes ?? "",
        }
      : null,
    competitorAwards,
  });

  let model = "stub";
  let stubbed = true;
  let structured;
  try {
    structured = await completeStructuredForTenant({
      organizationId,
      feature: "winner_analysis",
      schema: winnerAnalysisSchema,
      toolName: "record_winner_analysis",
      toolDescription:
        "Record the winner analysis: winner profile, our gaps, unrecognized strengths and recommendations.",
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 2400,
      temperature: 0.2,
      cacheSystem: true,
    });
    model = `${structured.provider}:${structured.model}`;
    stubbed = structured.stubbed;
  } catch (err) {
    // BL-16 Phase B-3d — refund the request slot when the AI call fails;
    // the user got no analysis, shouldn't burn a slot.
    await refundQuota(organizationId, "aiRequestsPerMonth");
    log.error("[winner-analysis]", "AI call failed", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "AI call failed.",
    };
  }

  if (!structured.data) {
    log.warn("[winner-analysis]", "structured parse failed", {
      parseError: structured.parseError,
      viaTool: structured.viaTool,
      rawSnippet: structured.text.slice(0, 240),
    });
    return {
      ok: false,
      error: `${structured.parseError ?? "AI response did not match the expected shape."} Re-run, or check the API key.`,
    };
  }
  const parsed = structured.data;

  const cap = (s: string, n = 1200) => s.slice(0, n);

  const analysisValues = {
    organizationId,
    proposalId,
    competitorName,
    winnerProfileSummary: cap(parsed.winnerProfileSummary),
    gapsWeHad: cap(parsed.gapsWeHad),
    ourStrengthsUnrecognized: cap(parsed.ourStrengthsUnrecognized),
    recommendations: cap(parsed.recommendations),
    sourceUsaspending: competitorAwards,
    model,
    stubbed,
    createdByUserId: actor.userId,
    updatedAt: new Date(),
  };

  // Sequential upsert per Neon-pgbouncer rule.
  const [existing] = await db
    .select({ id: proposalWinnerAnalyses.id })
    .from(proposalWinnerAnalyses)
    .where(and(eq(proposalWinnerAnalyses.proposalId, proposalId), eq(proposalWinnerAnalyses.organizationId, organizationId)))
    .limit(1);

  if (existing) {
    const { createdByUserId: _ignored, ...update } = analysisValues;
    void _ignored;
    await db
      .update(proposalWinnerAnalyses)
      .set(update)
      .where(and(eq(proposalWinnerAnalyses.organizationId, organizationId), eq(proposalWinnerAnalyses.id, existing.id)));
  } else {
    await db.insert(proposalWinnerAnalyses).values(analysisValues);
  }

  await recordAudit({
    organizationId,
    actor: { userId: actor.userId, email: actor.email },
    action: "proposal.winner_analysis.run",
    resourceType: "proposal_winner_analysis",
    resourceId: proposalId,
    metadata: {
      proposalId,
      competitorName,
      competitorAwardsFound: competitorAwards.length,
      stubbed,
      model,
    },
  });


  return {
    ok: true,
    competitorAwardsFound: competitorAwards.length,
    analysis: {
      competitorName,
      winnerProfileSummary: analysisValues.winnerProfileSummary,
      gapsWeHad: analysisValues.gapsWeHad,
      ourStrengthsUnrecognized: analysisValues.ourStrengthsUnrecognized,
      recommendations: analysisValues.recommendations,
      sourceUsaspending: competitorAwards,
      model,
      stubbed,
      updatedAt: analysisValues.updatedAt.toISOString(),
    },
  };
}

