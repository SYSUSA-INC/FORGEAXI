/**
 * Phase 14d — pattern intel gatherer for the section drafter.
 *
 * Collects four signals at draft time:
 *
 *   1. winningPatterns — top corpus chunks from won proposals that
 *      align with this section's title/kind. Pulls embeddings via
 *      cosine similarity, filtered by knowledge_artifact.outcome_label
 *      = 'won' (Phase 14a).
 *
 *   2. lostPatterns — small sample from lost proposals so the prompt
 *      can warn the model away from known-bad shapes.
 *
 *   3. complianceGaps — pre-flight (Phase 14c) verdicts for items
 *      mapped to this section that landed at 'partial' or
 *      'not_addressed'. The drafter MUST address these.
 *
 *   4. sectionSignal — Phase 14b reviewer pass-rate deltas for this
 *      section kind, so the model knows where the bar sits.
 *
 *   5. editFeedback — BL-9 Slice 7: what this team's section owners
 *      keep and strike when they resolve tracked changes, so drafts
 *      move toward the phrasing that survives review.
 *
 * All five are best-effort. Any missing signal returns empty/null
 * and the drafter still works — pattern intel is additive context.
 *
 * BL-AIX Phase 1c — `holdoutProposalId` marks a golden-eval case: no
 * corpus chunk harvested from that proposal, no decision or debrief
 * recorded on it, and no review comment or pre-flight verdict on the
 * section reaches the drafter, since all of them quote the winning text.
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  complianceItems,
  proposals,
  type ProposalSectionKind,
} from "@/db/schema";
import { gatherEditFeedbackForSection } from "@/lib/edit-feedback";
import { gatherWritingSignals } from "@/lib/writing-signals";
import { embedBatch, vectorToPgLiteral } from "@/lib/embeddings";
import { getSectionSignals } from "@/lib/section-signals";
import type {
  SectionDraftPatternIntel,
} from "@/lib/ai-prompts";
import { log } from "@/lib/log";

const TOP_WIN = 4;
const TOP_LOSS = 2;
const EXCERPT_CAP = 700;

export async function gatherPatternIntelForSection(input: {
  sectionId: string;
  organizationId: string;
  /** BL-AIP-6 — reviewer comments are looked up per proposal + section. */
  proposalId?: string;
  sectionTitle: string;
  sectionKind: ProposalSectionKind;
  agency: string;
  naicsCode: string;
  opportunityDescription: string;
  holdoutProposalId?: string;
}): Promise<SectionDraftPatternIntel> {
  const holdout = input.holdoutProposalId;
  // Compose a query string broadly equivalent to brain-suggest, but
  // weighted toward "what does a winning section of this kind look
  // like". We deliberately omit the reviewer's free text — this isn't
  // search, it's pattern retrieval.
  const composed = [
    `Section: ${input.sectionTitle} (${input.sectionKind.replace(/_/g, " ")})`,
    input.agency ? `Agency: ${input.agency}` : "",
    input.naicsCode ? `NAICS ${input.naicsCode}` : "",
    input.opportunityDescription
      ? `Opportunity: ${input.opportunityDescription.slice(0, 600)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  // Run the queries in parallel. None of them block draft generation —
  // failures degrade silently to empty arrays / null.
  const [winningPatterns, lostPatterns, complianceGaps, sectionSignal, editFeedback, writingSignals] =
    await Promise.all([
      retrieveCorpusByOutcome(input.organizationId, composed, "won", TOP_WIN, holdout),
      retrieveCorpusByOutcome(input.organizationId, composed, "lost", TOP_LOSS, holdout),
      // A section that was never written has no pre-flight verdicts.
      holdout ? Promise.resolve([]) : gatherComplianceGapsForSection(input.organizationId, input.sectionId),
      gatherSectionSignal(input.organizationId, input.sectionKind),
      gatherEditFeedbackForSection({
        organizationId: input.organizationId,
        sectionKind: input.sectionKind,
        excludeProposalId: holdout,
      }),
      // BL-AIP-6 — draft acceptance, reviewer comments, debrief
      // weaknesses and winner gaps. Best-effort like the rest.
      input.proposalId
        ? gatherWritingSignals({
            organizationId: input.organizationId,
            proposalId: input.proposalId,
            sectionId: input.sectionId,
            sectionKind: input.sectionKind,
            agency: input.agency,
            holdout: !!holdout,
          }).catch((err: unknown) => {
            log.warn("[14d]", "writing signals failed", { error: err });
            return null;
          })
        : Promise.resolve(null),
    ]);

  return {
    winningPatterns,
    lostPatterns,
    complianceGaps,
    sectionSignal,
    editFeedback,
    writingSignals,
  };
}

async function retrieveCorpusByOutcome(
  organizationId: string,
  query: string,
  outcomeLabel: "won" | "lost",
  limit: number,
  excludeProposalId?: string,
): Promise<{ excerpt: string; provenance: string }[]> {
  if (query.trim().length < 6) return [];
  let queryVec: number[];
  try {
    const r = await embedBatch([query], { organizationId, feature: "embedding_query" });
    if (r.stubbed) return []; // no signal in stub vectors
    queryVec = r.vectors[0]!;
  } catch (err) {
    log.warn("[14d]", "embedding failed", { error: err });
    return [];
  }
  const literal = vectorToPgLiteral(queryVec);
  try {
    const r = await db.execute(sql`
      SELECT
        c.content                 AS content,
        a.title                   AS artifact_title,
        a.kind                    AS artifact_kind,
        1 - (c.embedding <=> ${literal}::vector) AS similarity
      FROM knowledge_artifact_chunk c
      INNER JOIN knowledge_artifact a ON a.id = c.artifact_id
      WHERE c.organization_id = ${organizationId}
        AND a.archived_at IS NULL
        AND c.embedding IS NOT NULL
        AND a.outcome_label = ${outcomeLabel}
        ${excludeProposalId ? sql`AND (a.metadata ->> 'proposalId') IS DISTINCT FROM ${excludeProposalId}` : sql``}
      ORDER BY c.embedding <=> ${literal}::vector
      LIMIT ${limit}
    `);
    type Row = {
      content: string;
      artifact_title: string;
      artifact_kind: string;
      similarity: number | string;
    };
    const rows = ((r as unknown as { rows?: Row[] }).rows ??
      (r as unknown as Row[])) as Row[];
    return rows.map((row) => ({
      excerpt: (row.content ?? "").slice(0, EXCERPT_CAP),
      provenance: `${row.artifact_kind ?? "artifact"} · ${row.artifact_title ?? "(untitled)"}`,
    }));
  } catch (err) {
    log.warn("[14d]", "retrieval failed", { outcomeLabel, error: err });
    return [];
  }
}

async function gatherComplianceGapsForSection(
  organizationId: string,
  sectionId: string,
): Promise<SectionDraftPatternIntel["complianceGaps"]> {
  // Pull all compliance items mapped to this section. Surface gaps
  // for items the human marked as not_addressed/partial, OR for
  // items where the AI pre-flight (Phase 14c) flagged the same.
  // Items already 'complete' are skipped. compliance_item has no
  // organization_id of its own, so the tenant filter rides the
  // proposals join (BL-TENANT-AUDIT 2026-09).
  type Row = {
    id: string;
    number: string;
    requirementText: string;
    status: string;
    aiAssessment: {
      suggestedStatus?: string;
      gap?: string;
      suggestion?: string;
    } | null;
  };
  const rows = (await db
    .select({
      id: complianceItems.id,
      number: complianceItems.number,
      requirementText: complianceItems.requirementText,
      status: complianceItems.status,
      aiAssessment: complianceItems.aiAssessment,
    })
    .from(complianceItems)
    .innerJoin(proposals, eq(proposals.id, complianceItems.proposalId))
    .where(
      and(
        eq(complianceItems.organizationId, organizationId),
        eq(proposals.organizationId, organizationId),
        eq(complianceItems.proposalSectionId, sectionId),
      ),
    )) as Row[];

  const gaps: SectionDraftPatternIntel["complianceGaps"] = [];
  for (const r of rows) {
    if (r.status === "complete" || r.status === "not_applicable") continue;
    const ai = r.aiAssessment;
    gaps.push({
      requirementNumber: r.number || "(unset)",
      requirementText: r.requirementText.slice(0, 600),
      gap:
        ai?.gap?.toString().slice(0, 400) ||
        (r.status === "partial"
          ? "Marked partial — strengthen the response."
          : "Not yet addressed."),
      suggestion: ai?.suggestion?.toString().slice(0, 400) || "",
    });
  }
  return gaps.slice(0, 12);
}

async function gatherSectionSignal(
  organizationId: string,
  sectionKind: ProposalSectionKind,
): Promise<SectionDraftPatternIntel["sectionSignal"]> {
  try {
    const { rows } = await getSectionSignals(organizationId);
    const row = rows.find((r) => r.kind === sectionKind);
    if (!row || row.totalSignals === 0) return null;
    const won = row.byOutcome.won;
    const lost = row.byOutcome.lost;
    if (won.total === 0 && lost.total === 0) return null;
    return {
      wonPassRate: won.total > 0 ? won.passRate : null,
      lostPassRate: lost.total > 0 ? lost.passRate : null,
      sampleSize: row.totalSignals,
    };
  } catch (err) {
    log.warn("[14d]", "section signal lookup failed", { error: err });
    return null;
  }
}
