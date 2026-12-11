import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunities, opportunityCapabilityMatrices, opportunityEvaluations, proposalOutcomes } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { computeAutoScores, effectiveScores, EVALUATION_SCORE_KEYS, type AutoScores } from "@/lib/evaluation-auto";
import { listPastPerformance } from "@/lib/past-performance";

/**
 * BL-EVAL-AUTO — reads what the scorecard is calculated from (the
 * opportunity, its capability matrix, the company's past performance and
 * its won awards) and keeps a saved scorecard in step with the matrix.
 */
export async function loadAutoScores(organizationId: string, opportunityId: string): Promise<AutoScores | null> {
  const [opp] = await db
    .select({ agency: opportunities.agency, valueLow: opportunities.valueLow, valueHigh: opportunities.valueHigh })
    .from(opportunities)
    .where(and(eq(opportunities.id, opportunityId), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) return null;
  const [[matrix], pastPerformance, won] = await Promise.all([
    db
      .select({ questions: opportunityCapabilityMatrices.questions, answers: opportunityCapabilityMatrices.answers })
      .from(opportunityCapabilityMatrices)
      .where(and(eq(opportunityCapabilityMatrices.opportunityId, opportunityId), eq(opportunityCapabilityMatrices.organizationId, organizationId)))
      .limit(1),
    listPastPerformance(organizationId),
    db
      .select({ awardValue: proposalOutcomes.awardValue })
      .from(proposalOutcomes)
      .where(and(eq(proposalOutcomes.organizationId, organizationId), eq(proposalOutcomes.outcomeType, "won"))),
  ]);
  return computeAutoScores({
    questions: matrix?.questions ?? [],
    answers: matrix?.answers ?? {},
    agency: opp.agency,
    valueLow: opp.valueLow,
    valueHigh: opp.valueHigh,
    pastPerformance,
    wonAwardValues: won.map((w) => w.awardValue),
  });
}

/**
 * After a matrix answer changes: a saved scorecard's scores that were not
 * set by hand follow their new calculated values. An opportunity with no
 * saved scorecard is left alone (its screen shows the calculated values
 * until someone saves). Audited when a score moves.
 */
export async function refreshEvaluationFromMatrix(
  organizationId: string,
  opportunityId: string,
  actor: { userId: string | null; email?: string | null },
): Promise<void> {
  const [row] = await db
    .select()
    .from(opportunityEvaluations)
    .where(and(eq(opportunityEvaluations.organizationId, organizationId), eq(opportunityEvaluations.opportunityId, opportunityId)))
    .limit(1);
  if (!row) return;
  const auto = await loadAutoScores(organizationId, opportunityId);
  if (!auto) return;
  const next = effectiveScores(row, auto, row.manualScores ?? {});
  const moved = EVALUATION_SCORE_KEYS.filter((k) => next[k] !== row[k]);
  if (moved.length === 0) return;
  await db
    .update(opportunityEvaluations)
    .set({ ...next, updatedAt: new Date() })
    .where(and(eq(opportunityEvaluations.organizationId, organizationId), eq(opportunityEvaluations.opportunityId, opportunityId)));
  await recordAudit({
    organizationId,
    actor,
    action: "opportunity.evaluation.auto_update",
    resourceType: "opportunity_evaluation",
    resourceId: opportunityId,
    metadata: {
      opportunityId,
      changed: Object.fromEntries(moved.map((k) => [k, { from: row[k], to: next[k] }])),
    },
  });
}
