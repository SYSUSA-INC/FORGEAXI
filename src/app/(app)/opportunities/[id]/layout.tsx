import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { opportunities, users } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { LifecycleChevron } from "@/components/lifecycle/LifecycleChevron";
import { lifecycleForOpportunity } from "@/lib/lifecycle";
import { matrixComplete } from "@/lib/opportunity-decision";
import { STAGE_COLORS, STAGE_LABELS } from "@/lib/opportunity-types";
import { opportunitySteps, stageRollup } from "@/lib/opportunity-steps";
import { loadStepSignals } from "@/lib/opportunity-steps-store";
import { OpportunitySteps } from "./OpportunitySteps";
import { DeleteOpportunityButton } from "./DeleteOpportunityButton";
import { RemoveFromPipelineButton } from "../../pipeline/RemoveFromPipelineButton";
import { scoutUndoCandidate } from "@/lib/scout-undo";
import { safeQuery } from "@/lib/schema-resilience";
import { SendForReviewButton } from "./review/SendForReviewButton";
import { withAlpha } from "@/lib/theme-colors";
import { normalizeSourceUrl, sourceHost, sourceLabel } from "@/lib/opportunity-source";

export const dynamic = "force-dynamic";

export default async function OpportunityDetailLayout({
  params,
  children,
}: {
  params: { id: string };
  children: React.ReactNode;
}) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [row] = await db
    .select({
      opp: opportunities,
      ownerName: users.name,
      ownerEmail: users.email,
    })
    .from(opportunities)
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .where(
      and(
        eq(opportunities.id, params.id),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!row) notFound();
  const { opp } = row;
  // BL-NAV-DECIDE — at the Evaluate stages, a complete capability matrix puts the opportunity under Decide.
  // BL-NAV-OPP-STEPS — the same read feeds the steps row under the chevron.
  const signals = await loadStepSignals(organizationId, opp);
  const complete = matrixComplete(signals);
  const steps = opportunitySteps(signals);
  const stageColor = STAGE_COLORS[opp.stage];
  // BL-STAB-14b item 2 — the lifecycle's name; an Evaluate opportunity whose matrix is complete reads Decide, as the chevron does.
  const stageLabel = opp.stage === "sources_sought" && complete ? "Decide" : STAGE_LABELS[opp.stage];
  const sourceUrl = normalizeSourceUrl(opp.sourceUrl);
  // BL-SCOUT-UNDO-ADD — added from Scout and not moved on since: it can go back to Scout.
  const undoable = !!(await safeQuery(() => scoutUndoCandidate(organizationId, opp.id), null, { tag: "opportunity.scout.undo" }));

  return (
    <>
      <PageHeader
        eyebrow="Opportunity"
        title={opp.title}
        subtitle={[opp.agency, opp.office].filter(Boolean).join(" · ") || undefined}
        below={
          <p className="font-mono text-[11px] uppercase tracking-label text-muted">
            Source: {sourceLabel(opp.source)}
            {sourceUrl ? (
              <>
                {" · "}
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="normal-case tracking-normal text-cobalt hover:underline">
                  {sourceHost(sourceUrl)} ↗
                </a>
              </>
            ) : null}
          </p>
        }
        actions={
          <>
            <Link href="/pipeline" className="aur-link">
              Back to Pipeline
            </Link>
            <SendForReviewButton opportunityId={opp.id} />
            {undoable ? <RemoveFromPipelineButton opportunityId={opp.id} title={opp.title} variant="button" /> : null}
            <DeleteOpportunityButton id={opp.id} title={opp.title} />
          </>
        }
        meta={[
          { label: "Stage", value: stageLabel },
          {
            label: "Value",
            value:
              opp.valueLow || opp.valueHigh
                ? `${opp.valueLow || "—"} – ${opp.valueHigh || "—"}`
                : "—",
          },
          {
            label: "Your PWin",
            value: `${opp.pWin}%`,
            accent:
              opp.pWin >= 60 ? "emerald" : opp.pWin >= 30 ? "gold" : undefined,
          },
          {
            label: "Owner",
            value: row.ownerName ?? row.ownerEmail ?? "Unassigned",
          },
        ]}
      />

      {/* BL-NAV-LIFECYCLE — where this pursuit is on the seven-stage lifecycle. */}
      <LifecycleChevron current={lifecycleForOpportunity(opp.stage, complete)} dots={stageRollup(steps.shown)} />

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-layer/10 bg-layer/[0.02] px-4 py-3">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: stageColor }}
        />
        <div className="font-mono text-[11px] uppercase tracking-label text-muted">
          Current stage
        </div>
        <div
          className="rounded-md px-2 py-1 font-mono text-[11px] uppercase tracking-label"
          style={{
            color: stageColor,
            backgroundColor: withAlpha(stageColor, 0.1),
            border: `1px solid ${withAlpha(stageColor, 0.25)}`,
          }}
        >
          {stageLabel}
        </div>
      </div>

      <OpportunitySteps id={opp.id} shown={steps.shown} later={steps.later} decideEarly={steps.decideEarly} />

      {children}
    </>
  );
}
