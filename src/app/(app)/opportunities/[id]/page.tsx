import { STAGE_LABELS } from "@/lib/opportunity-types";
import { isExpired } from "@/lib/opportunity-expired";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { opportunities } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { loadResourceJob } from "@/lib/ai-jobs";
import { getBriefTrack, latestBrief, toStoredBrief } from "@/lib/briefs";
import { safeQuery } from "@/lib/schema-resilience";
import { Panel } from "@/components/ui/Panel";
import { OpportunityForm } from "../OpportunityForm";
import { listOpportunityOwners } from "../actions";
import { OpportunityBriefPanel } from "./ai/OpportunityBriefPanel";
import { CustomerContactsPanel } from "./CustomerContactsPanel";
import { OpportunityAttachmentsPanel } from "./OpportunityAttachmentsPanel";
import { AnalyzeSection, CapabilityMatrixSection, QuestionnaireSection } from "./EvaluateSections";
import { OpportunityDocsAndAIPanel } from "./OpportunityDocsAndAIPanel";
import { PwinPanel } from "./PwinPanel";
import { ReportsStrip } from "./ReportsStrip";
import { NextActionPanel } from "@/components/intelligence/NextActionPanel";
import { RecompeteRadarPanel } from "@/components/intelligence/RecompeteRadarPanel";

// BL-SCOUT-AMEND — "Check SAM.gov now" downloads the solicitation's new attachments;
// BL-PIPELINE-FLOW 2b — Analyze runs from this page in the background (BL-STAB-15).
export const maxDuration = 300;

export const dynamic = "force-dynamic";

function toIsoOrNull(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

export default async function OpportunityOverviewPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [opp] = await db
    .select()
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, params.id),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!opp) notFound();

  const owners = await listOpportunityOwners();

  // BL-AIP-7a — the last stored pursuit brief and how past calls held up.
  const [briefRow, briefTrack, briefJob] = await Promise.all([
    safeQuery(
      () => latestBrief({ organizationId, kind: "pursuit", opportunityId: opp.id }),
      null,
      { tag: "opportunity.brief" },
    ),
    safeQuery(() => getBriefTrack({ organizationId }), {
      n: 0,
      correct: 0,
      wrong: 0,
      inconclusive: 0,
      accuracy: null,
    }, { tag: "opportunity.briefTrack" }),
    // BL-STAB-15 part 2a — a brief running in the background, or just settled.
    safeQuery(() => loadResourceJob({ organizationId, userId: user.id, kind: "opportunity_brief", resourceId: opp.id }), null, { tag: "opportunity.briefJob" }),
  ]);

  return (
    <>
    {/* BL-NAV-LIFECYCLE 2b-2 — the opportunity's reports and decision (E-9). */}
    {/* BL-EVAL-EXPIRED — why it is no longer in its stage's list, and how it comes back. */}
    {isExpired(opp) ? (
      <p role="status" className="mb-4 rounded-lg border border-red/30 bg-red/[0.06] px-4 py-3 font-body text-[13px] leading-[1.5] text-text">
        <strong className="font-semibold">Expired.</strong> The response date ({opp.responseDueDate?.toISOString().slice(0, 10)}) has passed, so this opportunity is listed under Expired and not under {STAGE_LABELS[opp.stage]}. Nothing is deleted. If the customer moved the date, change the response due date below and save: it returns to its stage.
      </p>
    ) : null}
    <ReportsStrip opportunityId={opp.id} />
    {/* BL-OPP-OVERVIEW-LAYOUT (owner, 2026-12-04: "I want the critical information on top,
        easily visible to the eye, and then the underlying information"; then "the bottom 3
        boxes be AI Pursuit Brief, Analyze, and Questionnaire ... making them horizontal").
        Wide screens: left (wider) the details; right the next action, the attachments, the
        capability matrix, PWin, the document review, contacts; under both, the pursuit
        brief, Analyze and the questionnaire side by side. Narrow screens: one column, the
        most critical first (the `order-*` classes; the wrappers are `contents` until xl). */}
    <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[3fr_2fr] xl:items-start">
      <div className="order-2 min-w-0 xl:order-none">
          <Panel title="Opportunity details">
            <OpportunityForm
              mode="edit"
              id={opp.id}
              owners={owners}
              initial={{
                title: opp.title,
                agency: opp.agency,
                office: opp.office,
                stage: opp.stage,
                solicitationNumber: opp.solicitationNumber,
                noticeId: opp.noticeId,
                source: opp.source,
                sourceUrl: opp.sourceUrl,
                valueLow: opp.valueLow,
                valueHigh: opp.valueHigh,
                releaseDate: toIsoOrNull(opp.releaseDate),
                responseDueDate: toIsoOrNull(opp.responseDueDate),
                awardDate: toIsoOrNull(opp.awardDate),
                naicsCode: opp.naicsCode,
                pscCode: opp.pscCode,
                setAside: opp.setAside,
                contractType: opp.contractType,
                placeOfPerformance: opp.placeOfPerformance,
                market: opp.market,
                marketState: opp.marketState,
                incumbent: opp.incumbent,
                description: opp.description,
                pWin: opp.pWin,
                ownerUserId: opp.ownerUserId,
              }}
            />
          </Panel>
      </div>
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
        {/* BL-NEXT-ACTION 5a — what to do next on this pursuit, and why. */}
        <div className="order-1 min-w-0 empty:hidden xl:order-none">
          <NextActionPanel opportunityId={opp.id} />
        </div>
        {/* BL-PIPELINE-FLOW part 2 — every attachment, to open and review. */}
        <div className="order-3 min-w-0 empty:hidden xl:order-none">
          <OpportunityAttachmentsPanel opportunityId={opp.id} />
        </div>
        <div className="order-5 min-w-0 empty:hidden xl:order-none">
          <CapabilityMatrixSection opportunityId={opp.id} />
        </div>
        <div className="order-6 flex min-w-0 flex-col gap-4 empty:hidden xl:order-none">
          <PwinPanel organizationId={organizationId} opportunityId={opp.id} />
          {/* BL-FB-WIN-RECOMPETE — have we bid this before? Renders nothing when not. */}
          <RecompeteRadarPanel
            organizationId={organizationId}
            target={{ kind: "opportunity", id: opp.id }}
          />
        </div>
        <div className="order-9 min-w-0 empty:hidden xl:order-none">
          <OpportunityDocsAndAIPanel opportunityId={opp.id} />
        </div>
        {/* BL-FB-X-CRM — who we know at this agency; nothing when the agency is blank. */}
        <div className="order-10 min-w-0 empty:hidden xl:order-none">
          <CustomerContactsPanel organizationId={organizationId} opportunityId={opp.id} />
        </div>
      </div>
      <div className="contents xl:col-span-2 xl:grid xl:grid-cols-3 xl:items-start xl:gap-4">
        <div className="order-4 min-w-0 empty:hidden xl:order-none">
          <OpportunityBriefPanel
            opportunityId={opp.id}
            initial={briefRow ? toStoredBrief(briefRow) : null}
            track={briefTrack}
            initialJob={briefJob}
          />
        </div>
        <div className="order-7 min-w-0 empty:hidden xl:order-none">
          <AnalyzeSection opportunityId={opp.id} />
        </div>
        <div className="order-8 min-w-0 empty:hidden xl:order-none">
          <QuestionnaireSection opportunityId={opp.id} />
        </div>
      </div>
    </div>
    </>
  );
}
