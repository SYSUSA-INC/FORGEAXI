/**
 * BL-NAV-OPP-STEPS — what the steps row on an opportunity needs to know,
 * read once per page. A step of a stage not reached yet is not read (its
 * signals stay empty); a read that fails leaves its step "not started"
 * rather than breaking the page. Every tenant-table query carries
 * organizationId; the caller owns auth and has already loaded the
 * opportunity for this organization. Server-only.
 */
import "server-only";

import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunityComplianceMatrices, opportunityCompetitors, opportunityEvaluations } from "@/db/schema";
import { partnerSummaries } from "@/lib/capture-store";
import { developSummaries } from "@/lib/develop-store";
import { lifecycleIndex } from "@/lib/lifecycle";
import { matrixComplete } from "@/lib/opportunity-decision";
import { evaluateSignals } from "@/lib/opportunity-decision-store";
import { isClosedStage } from "@/lib/opportunity-stage-map";
import { reachedGroup, type StepSignals } from "@/lib/opportunity-steps";
import { planSummaries } from "@/lib/plan-store";
import { safeQuery } from "@/lib/schema-resilience";
import type { OpportunityStage } from "@/db/schema";

type Opp = { id: string; stage: OpportunityStage; agency: string; responseDueDate: Date | null; ownerUserId: string | null };

export async function loadStepSignals(organizationId: string, opp: Opp, now: Date = new Date()): Promise<StepSignals> {
  const ids = [opp.id];
  const sig = (await safeQuery(() => evaluateSignals(organizationId, ids), new Map(), { tag: "opportunity.steps.signals" })).get(opp.id);
  const questions = sig?.questions ?? 0;
  const answered = sig?.answered ?? 0;
  const upTo = lifecycleIndex(reachedGroup(opp.stage, matrixComplete({ questions, answered })));
  const reaches = (g: "decide" | "capture") => lifecycleIndex(g) <= upTo;
  const [partners, scorecard, competitors, plan, develop, compliance] = await Promise.all([
    safeQuery(() => partnerSummaries(organizationId, ids), new Map(), { tag: "opportunity.steps.partners" }),
    reaches("decide")
      ? safeQuery(() => db.select({ id: opportunityEvaluations.opportunityId }).from(opportunityEvaluations).where(and(eq(opportunityEvaluations.organizationId, organizationId), eq(opportunityEvaluations.opportunityId, opp.id))).limit(1), [], { tag: "opportunity.steps.scorecard" })
      : [],
    reaches("capture")
      ? safeQuery(() => db.select({ n: count() }).from(opportunityCompetitors).where(and(eq(opportunityCompetitors.organizationId, organizationId), eq(opportunityCompetitors.opportunityId, opp.id))), [], { tag: "opportunity.steps.competitors" })
      : [],
    // Past Capture the stage itself says the plan is done; only at Plan does its content decide.
    opp.stage === "capture" ? safeQuery(() => planSummaries(organizationId, ids), new Map(), { tag: "opportunity.steps.plan" }) : new Map(),
    opp.stage === "pre_proposal" || opp.stage === "writing" ? safeQuery(() => developSummaries(organizationId, ids), new Map(), { tag: "opportunity.steps.develop" }) : new Map(),
    // BL-COMPLIANCE-OPP a2 — the Compliance step: its rows and how many have an answer.
    safeQuery(
      () =>
        db
          .select({ items: opportunityComplianceMatrices.items, answers: opportunityComplianceMatrices.answers })
          .from(opportunityComplianceMatrices)
          .where(and(eq(opportunityComplianceMatrices.organizationId, organizationId), eq(opportunityComplianceMatrices.opportunityId, opp.id)))
          .limit(1),
      [],
      { tag: "opportunity.steps.compliance" },
    ),
  ]);
  const comp = compliance[0];
  const counts = partners.get(opp.id)?.counts;
  const p = plan.get(opp.id);
  return {
    stage: opp.stage,
    overdue: !isClosedStage(opp.stage) && opp.stage !== "submitted" && opp.responseDueDate !== null && opp.responseDueDate.getTime() < now.getTime(),
    overview: { agency: opp.agency.trim() !== "", dueDate: opp.responseDueDate !== null, owner: opp.ownerUserId !== null },
    analysed: !!sig?.analysed,
    questions,
    answered,
    compliance: { rows: comp?.items.length ?? 0, answered: comp ? comp.items.filter((i) => comp.answers[i.id]).length : 0 },
    partners: { listed: counts ? counts.candidate + counts.invited + counts.answered + counts.chosen : 0, chosen: counts?.chosen ?? 0 },
    decision: sig?.decision?.decision ?? null,
    scorecardSaved: scorecard.length > 0,
    competitors: competitors[0]?.n ?? 0,
    planStarted: !!p && (p.people > 0 || p.milestones > 0 || p.charter !== "none"),
    hasProposal: !!develop.get(opp.id)?.state.hasProposal,
  };
}
