import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { opportunities, opportunityCapabilityMatrices, users } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { LifecycleChevron } from "@/components/lifecycle/LifecycleChevron";
import { lifecycleForOpportunity } from "@/lib/lifecycle";
import { computeCapabilityCoverage } from "@/lib/capability-coverage";
import { matrixComplete } from "@/lib/opportunity-decision";
import { STAGE_COLORS, STAGE_LABELS } from "@/lib/opportunity-types";
import { OpportunityTabs } from "./OpportunityTabs";
import { DeleteOpportunityButton } from "./DeleteOpportunityButton";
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
  let complete = false;
  if (opp.stage === "identified" || opp.stage === "sources_sought") {
    const [m] = await db
      .select({ questions: opportunityCapabilityMatrices.questions, answers: opportunityCapabilityMatrices.answers })
      .from(opportunityCapabilityMatrices)
      .where(and(eq(opportunityCapabilityMatrices.organizationId, organizationId), eq(opportunityCapabilityMatrices.opportunityId, opp.id)))
      .limit(1);
    const c = computeCapabilityCoverage(m?.questions ?? [], m?.answers ?? {});
    complete = matrixComplete({ questions: c.total, answered: c.answered });
  }
  const stageColor = STAGE_COLORS[opp.stage];
  const stageLabel = STAGE_LABELS[opp.stage];
  const sourceUrl = normalizeSourceUrl(opp.sourceUrl);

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
            <Link href="/opportunities" className="aur-link">
              Back
            </Link>
            <SendForReviewButton opportunityId={opp.id} />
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
            label: "PWin",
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
      <LifecycleChevron current={lifecycleForOpportunity(opp.stage, complete)} />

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

      <OpportunityTabs id={opp.id} />

      {children}
    </>
  );
}
