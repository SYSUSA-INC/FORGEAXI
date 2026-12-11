import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  opportunities,
  opportunityEvaluations,
  opportunityCapabilityMatrices,
} from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { Panel } from "@/components/ui/Panel";
import { EvaluationForm } from "./EvaluationForm";
import { GateDecisionPanel } from "./GateDecisionPanel";
import { DecisionPanel } from "./DecisionPanel";
import { decisionHistory, evaluateSignals, partnerSuggestions } from "@/lib/opportunity-decision-store";
import { decisionGaps } from "@/lib/opportunity-decision";
import { LessonsThatApplyPanel } from "./LessonsThatApplyPanel";
import Link from "next/link";
import { computeCapabilityCoverage } from "@/lib/capability-coverage";
import { answeredCount, threeAnswerCounts } from "@/lib/capability-matrix-types";
import { loadAutoScores } from "@/lib/evaluation-auto-store";

export const dynamic = "force-dynamic";

export default async function OpportunityEvaluationPage({
  params,
}: {
  params: { id: string };
}) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [opp] = await db
    .select({ id: opportunities.id, stage: opportunities.stage, agency: opportunities.agency, naicsCode: opportunities.naicsCode })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, params.id),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!opp) notFound();

  const [existing] = await db
    .select()
    .from(opportunityEvaluations)
    .where(and(eq(opportunityEvaluations.organizationId, organizationId), eq(opportunityEvaluations.opportunityId, params.id)))
    .limit(1);

  // BL-CAP-MATRIX — the questionnaire row, the requirement set it should
  // match, and the companies a gap could be covered by.
  const [matrix] = await db
    .select()
    .from(opportunityCapabilityMatrices)
    .where(
      and(
        eq(opportunityCapabilityMatrices.opportunityId, params.id),
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
      ),
    )
    .limit(1);
  // BL-NAV-LIFECYCLE 2a — the Evaluate decision while the opportunity is in
  // Evaluate (and its history after; it can still change in Capture, as a
  // new record); the gate panel moves it on from Capture.
  const inEvaluate = opp.stage === "identified" || opp.stage === "sources_sought";
  const [history, suggestions, signals, auto] = await Promise.all([
    decisionHistory(organizationId, params.id),
    partnerSuggestions(organizationId, params.id),
    evaluateSignals(organizationId, [params.id]),
    // BL-EVAL-AUTO — the scorecard's calculated values.
    loadAutoScores(organizationId, params.id),
  ]);
  if (!auto) notFound();
  const sig = signals.get(params.id);
  const coverage = matrix ? computeCapabilityCoverage(matrix.questions, matrix.answers) : null;
  const counts = threeAnswerCounts(matrix?.questions ?? [], matrix?.answers ?? {});
  const gaps = decisionGaps({ analysed: !!sig?.analysed, questions: sig?.questions ?? 0, answered: sig?.answered ?? 0, compliance: sig?.compliance ?? null });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="xl:col-span-2">
        <Panel title="Qualification scorecard" eyebrow="Weighted evaluation">
          <EvaluationForm opportunityId={params.id} initial={existing ?? null} auto={auto} />
        </Panel>
      </div>
      <div className="flex flex-col gap-4">
        {inEvaluate || history.length > 0 ? (
          <DecisionPanel opportunityId={params.id} history={history} partners={suggestions} gaps={gaps} cannotMeet={sig?.compliance.cannot ?? []} naics={opp.naicsCode} canDecide={inEvaluate || opp.stage === "qualification"} />
        ) : null}
        {inEvaluate || opp.stage === "won" || opp.stage === "lost" || opp.stage === "no_bid" ? null : <GateDecisionPanel opportunityId={params.id} />}
        {/* BL-LESSONS-LOOP 4b — confirmed lessons from bids like this one. */}
        <LessonsThatApplyPanel agency={opp.agency} naicsCode={opp.naicsCode} />
      </div>
      <div id="capability" className="scroll-mt-24 xl:col-span-3">
        {/* BL-NAV-LIFECYCLE 2b — the questionnaire lives on its own page; its summary here. */}
        <Panel
          title="Capability Matrix"
          eyebrow={matrix && matrix.questions.length > 0 ? `${answeredCount(matrix.questions, matrix.answers)} of ${matrix.questions.length} answered` : "Not built yet"}
          actions={
            <Link href={matrix && matrix.questions.length > 0 ? `/opportunities/${params.id}/capability` : `/opportunities/${params.id}/capability?build=1`} className="aur-btn aur-btn-ghost">
              {matrix && matrix.questions.length > 0 ? "Open the Capability Matrix" : "Build the Capability Matrix"}
            </Link>
          }
        >
          {matrix && matrix.questions.length > 0 ? (
            <p className="font-mono text-[12px] text-text">
              {coverage?.coverage == null ? "No coverage yet" : `Coverage ${Math.round(coverage.coverage * 100)}%`} · Yes {counts.yes} · Partial {counts.partial} · No {counts.no}
              {counts.na ? ` · N/A ${counts.na}` : ""}
              {coverage?.partnerNeeded ? " · partner needed" : ""}
            </p>
          ) : (
            <p className="font-body text-[13px] leading-[1.5] text-muted">ForgeAXI lists the capabilities the solicitation requires of a bidder; you assess the company against each: Yes, Partial with a percentage, or No.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
