import Link from "next/link";
import { loadResourceJob } from "@/lib/ai-jobs";
import { requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { burnDown, featureRoutingRows } from "@/lib/ai-control";
import { getAiControlState, getTenantAiUsage, listAiCapMembers, type AiControlState, type TenantAiUsage } from "@/lib/ai-engine-control";
import { AI_FEATURES, aiFeatureLabel } from "@/lib/ai-features";
import { SECTION_DRAFT_PROMPT_VERSION } from "@/lib/ai-prompts";
import { listEvalRuns, listGoldenCases } from "@/lib/golden-eval";
import { loadRatingsAndCalibration, type JudgeCalibration } from "@/lib/eval-ratings";
import { agreement } from "@/lib/draft-judge-logic";
import { BRAIN_RETRIEVAL_VERSION } from "@/lib/brain-rank";
import { listRetrievalEvalRuns } from "@/lib/retrieval-eval";
import type { RetrievalCaseResult, RetrievalSummary } from "@/lib/retrieval-eval-logic";
import { safeQuery } from "@/lib/schema-resilience";
import { getAIEngineStatus } from "@/lib/settings-status";
import { AIEngineTab } from "../AIEngineTab";
import { AiControlPanel } from "./AiControlPanel";
import { PeopleUsagePanel } from "./PeopleUsagePanel";
import { AiLimitsPanel } from "./AiLimitsPanel";
import { GoldenEvalPanel, type MyRatings } from "./GoldenEvalPanel";
import { RetrievalEvalPanel } from "./RetrievalEvalPanel";
import { ResearchPanel } from "./ResearchPanel";
import { getResearchState, type ResearchState } from "@/lib/research-store";
import { DEFAULT_RESEARCH_SETTINGS } from "@/lib/research-logic";

export const dynamic = "force-dynamic";

// Mirrors requireOrgAdmin's role list (the action re-checks server-side).
const ORG_ADMIN_ROLES = ["admin"];

const EMPTY_STATE: AiControlState = {
  hasSubscription: false,
  tierName: null,
  platformTokenCap: 0,
  platformRequestCap: 0,
  effectiveTokenCap: 0,
  effectiveRequestCap: 0,
  budget: {},
  caps: {},
  prepareAhead: true,
  aiModels: {},
  tokensUsed: 0,
  requestsUsed: 0,
  provider: "stub",
  routingOn: true,
};

const EMPTY_RESEARCH: ResearchState = {
  settings: DEFAULT_RESEARCH_SETTINGS,
  planAllowance: 0,
  cap: 0,
  used: 0,
  remaining: 0,
  trialEnded: false,
  packBalance: 0,
  available: 0,
  provider: "stub",
  providerReady: false,
};

export default async function AiEnginePage() {
  const { user, organizationId } = await requireCurrentOrg();
  const isAdmin = user.isSuperadmin || (!!user.role && ORG_ADMIN_ROLES.includes(user.role));

  const aiStatus = getAIEngineStatus();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  // BL-AIP-7c — the control panel's state and this month's usage;
  // BL-AIP-5b — golden eval history and the size of the golden set.
  const [state, usage, runs, cases, retrievalRuns, research, members, evalJob] = await Promise.all([
    safeQuery<AiControlState>(() => getAiControlState({ organizationId }), EMPTY_STATE, { tag: "ai-engine.state" }),
    safeQuery<TenantAiUsage>(
      () => getTenantAiUsage({ organizationId, since: monthStart }),
      { byFeature: [], daily: [] },
      { tag: "ai-engine.usage" },
    ),
    safeQuery(() => listEvalRuns({ organizationId, limit: 12 }), [], { tag: "ai-engine.evalRuns" }),
    safeQuery(() => listGoldenCases({ organizationId, limit: 50 }), [], { tag: "ai-engine.goldenCases" }),
    safeQuery(() => listRetrievalEvalRuns({ organizationId, limit: 8 }), [], { tag: "ai-engine.retrievalRuns" }),
    safeQuery<ResearchState>(() => getResearchState({ organizationId }), EMPTY_RESEARCH, { tag: "ai-engine.research" }),
    // BL-AI-COST part 2 — the members a company admin can give a limit.
    isAdmin ? safeQuery(() => listAiCapMembers({ organizationId }), [], { tag: "ai-engine.capMembers" }) : Promise.resolve([]),
    // BL-STAB-15 part 5c — "Run eval" is a background job: its latest run.
    isAdmin
      ? safeQuery(() => loadResourceJob({ organizationId, userId: user.id, kind: "golden_eval", resourceId: organizationId }), null, { tag: "ai-engine.evalJob" })
      : Promise.resolve(null),
  ]);

  // BL-AIX Phase 1h-2 — expert ratings of the listed runs and the judge's calibration.
  const rated = await safeQuery(
    () => loadRatingsAndCalibration({ organizationId, runIds: runs.map((r) => r.id) }),
    { ratings: [], calibration: { overall: agreement([]), perDimension: { compliance: null, evaluation: null, specificity: null, clarity: null }, ratings: 0 } as JudgeCalibration },
    { tag: "ai-engine.ratings" },
  );
  const myRatings: MyRatings = Object.fromEntries(
    rated.ratings.filter((r) => r.raterUserId === user.id).map((r) => [`${r.runId}:${r.sectionId}`, { ...r.scores, note: r.note }]),
  );

  const monthLabel = monthStart.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="AI Engine"
        subtitle="What the AI does for your organization this month, what it may spend, and which model class each feature runs in."
        actions={
          <Link href="/settings" className="aur-link">
            ← Settings
          </Link>
        }
        meta={[
          { label: "Tokens this month", value: state.tokensUsed.toLocaleString("en-US") },
          {
            label: "Token cap",
            value: state.effectiveTokenCap === 0 ? "∞" : state.effectiveTokenCap.toLocaleString("en-US"),
          },
          { label: "Requests this month", value: state.requestsUsed.toLocaleString("en-US") },
          { label: "Tier", value: state.tierName ?? "—" },
        ]}
      />
      <AiControlPanel
        tierName={state.tierName}
        hasSubscription={state.hasSubscription}
        monthLabel={monthLabel}
        tokens={burnDown({ used: state.tokensUsed, cap: state.effectiveTokenCap, now })}
        requests={burnDown({ used: state.requestsUsed, cap: state.effectiveRequestCap, now })}
        platformTokenCap={state.platformTokenCap}
        platformRequestCap={state.platformRequestCap}
        budget={state.budget}
        prepareAhead={state.prepareAhead}
        daily={usage.daily}
        usageByFeature={usage.byFeature.map((f) => ({
          feature: f.feature,
          calls: f.calls,
          tokens: f.inputTokens + f.outputTokens,
          errors: f.errors,
          refused: f.quotaRefused,
        }))}
        routing={featureRoutingRows(state.aiModels, state.provider)}
        provider={state.provider}
        routingOn={state.routingOn}
        isAdmin={isAdmin}
      />
      {/* BL-AI-COST — who uses the AI this month; for company admins (owner, 2026-12-02). */}
      {isAdmin ? <PeopleUsagePanel monthLabel={monthLabel} people={usage.byPerson ?? []} /> : null}
      {/* BL-AI-COST part 2 — monthly request limits per person and per feature; company admins only. */}
      {isAdmin ? (
        <AiLimitsPanel
          monthLabel={monthLabel}
          hasSubscription={state.hasSubscription}
          caps={state.caps}
          people={members.map((m) => ({ ...m, used: usage.byPerson?.find((u) => u.userId === m.userId)?.calls ?? 0 }))}
          features={Object.keys(AI_FEATURES).map((feature) => {
            const f = usage.byFeature.find((u) => u.feature === feature);
            return { feature, label: aiFeatureLabel(feature), used: f ? f.calls - f.quotaRefused : 0 };
          })}
        />
      ) : null}
      <div className="mt-4">
        <ResearchPanel
          isAdmin={isAdmin}
          hasSubscription={state.hasSubscription}
          enabled={research.settings.enabled}
          allowedDomains={research.settings.allowedDomains}
          blockedDomains={research.settings.blockedDomains}
          monthlyCap={research.settings.monthlyCap}
          planAllowance={research.planAllowance}
          cap={research.cap}
          used={research.used}
          remaining={research.remaining}
          packBalance={research.packBalance}
          trialEnded={research.trialEnded}
          providerReady={research.providerReady}
          monthLabel={monthLabel}
        />
      </div>
      <div className="mt-4">
        <AIEngineTab status={aiStatus} />
      </div>
      <div className="mt-4">
        <GoldenEvalPanel
          runs={runs.map((r) => ({
            id: r.id,
            promptVersion: r.promptVersion,
            model: r.model,
            requestedModel: r.requestedModel,
            caseCount: r.caseCount,
            meanScore: r.meanScore,
            stubbed: r.stubbed,
            createdAt: r.createdAt.toISOString(),
            results: r.results,
          }))}
          goldenCases={cases.length}
          currentPromptVersion={SECTION_DRAFT_PROMPT_VERSION}
          isAdmin={isAdmin}
          calibration={rated.calibration}
          myRatings={myRatings}
          organizationId={organizationId}
          evalJob={evalJob}
        />
      </div>
      <div className="mt-4">
        <RetrievalEvalPanel
          runs={retrievalRuns.map((r) => ({
            id: r.id,
            retrievalVersion: r.retrievalVersion,
            embeddingProvider: r.embeddingProvider,
            caseCount: r.caseCount,
            stubbed: r.stubbed,
            createdAt: r.createdAt.toISOString(),
            summary: r.summary as RetrievalSummary,
            results: r.results as RetrievalCaseResult[],
          }))}
          currentVersion={BRAIN_RETRIEVAL_VERSION}
          isAdmin={isAdmin}
        />
      </div>
    </>
  );
}
