import Link from "next/link";
import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { opportunities, users } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { drillHref, windowStart } from "@/lib/pipeline-drill";
import { firstPerStage } from "@/lib/pipeline-next";
import { isHiddenExpired } from "@/lib/opportunity-expired";
import { STAGE_LABELS } from "@/lib/opportunity-types";
import { buildFunnelData, formatDollars } from "./funnel-stats";
import { PipelineFilters } from "./PipelineFilters";
import { PipelineFunnel } from "./PipelineFunnel";
import { RemoveFromPipelineButton } from "./RemoveFromPipelineButton";
import { scoutUndoCandidate } from "@/lib/scout-undo";
import { safeQuery } from "@/lib/schema-resilience";

export const dynamic = "force-dynamic";

const VALID_WINDOWS = new Set(["30", "90", "365", "all"]);
const VALID_MODES = new Set(["count", "value"]);

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: { days?: string; mode?: string; added?: string; moved?: string };
}) {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const windowKey =
    searchParams.days && VALID_WINDOWS.has(searchParams.days)
      ? (searchParams.days as "30" | "90" | "365" | "all")
      : "90";
  const mode =
    searchParams.mode && VALID_MODES.has(searchParams.mode)
      ? (searchParams.mode as "count" | "value")
      : "count";

  // BL-PIPE-DRILL — the same window rule the drilled lists use.
  const sinceCutoff = windowStart(windowKey, new Date());

  // Tenant predicate stays inline with the statement (the isolation
  // checker reads it per statement); `and()` drops the undefined arm.
  const found = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      agency: opportunities.agency,
      responseDueDate: opportunities.responseDueDate,
      createdAt: opportunities.createdAt,
      stage: opportunities.stage,
      pWin: opportunities.pWin,
      valueLow: opportunities.valueLow,
      valueHigh: opportunities.valueHigh,
      // BL-PIPELINE-COLUMNS — the stage lists' Source and Issue date.
      source: opportunities.source,
      sourceUrl: opportunities.sourceUrl,
      noticeId: opportunities.noticeId,
      releaseDate: opportunities.releaseDate,
      createdByName: users.name,
      createdByEmail: users.email,
    })
    .from(opportunities)
    .leftJoin(users, eq(users.id, opportunities.createdByUserId))
    .where(
      and(
        eq(opportunities.organizationId, organizationId),
        sinceCutoff ? gte(opportunities.createdAt, sinceCutoff) : undefined,
      ),
    );

  // BL-PIPELINE-EXPIRED (owner, 2026-12-09: "Hide, keep the record") — an
  // opportunity expired more than 7 days ago leaves this page and its
  // counts; it stays in Opportunities and every report.
  const rows = found.filter((r) => !isHiddenExpired(r));
  const data = buildFunnelData(rows);

  // BL-PIPELINE-FLOW — an opportunity just added from Scout lands here
  // (owner, 2026-12-03): it leads its stage's list and is named above.
  const addedId = typeof searchParams.added === "string" && /^[0-9a-f-]{36}$/i.test(searchParams.added) ? searchParams.added : null;
  const added = addedId ? rows.find((r) => r.id === addedId) ?? null : null;
  const addedUndoable = added ? !!(await safeQuery(() => scoutUndoCandidate(organizationId, added.id), null, { tag: "pipeline.added.undo" })) : false;
  // …and one just moved a stage on stays in view, first in its new stage.
  const movedId = typeof searchParams.moved === "string" && /^[0-9a-f-]{36}$/i.test(searchParams.moved) ? searchParams.moved : null;
  const lists = Object.fromEntries(
    firstPerStage(
      rows.map((r) => ({
        ...r,
        responseDueDate: r.responseDueDate ? r.responseDueDate.toISOString() : null,
        releaseDate: r.releaseDate ? r.releaseDate.toISOString() : null,
        createdByName: r.createdByName || r.createdByEmail || null,
      })),
      [added?.id ?? null, movedId],
    ),
  );

  const headerActions = (
    <>
      <Link href="/pipeline/identify?tab=scout&source=sam" className="aur-btn">
        Import from SAM.gov
      </Link>
      <Link href="/pipeline/review" className="aur-btn aur-btn-primary">
        + New opportunity
      </Link>
    </>
  );

  if (data.totalCount === 0) {
    return (
      <>
        <PageHeader
          eyebrow="Pipeline"
          title="Opportunity pipeline"
          subtitle={
            sinceCutoff
              ? `No opportunities created in this window. Widen the time range or seed new pursuits.`
              : "No opportunities yet. Create one or import a batch from SAM.gov."
          }
          actions={headerActions}
        />
        <PipelineFilters currentWindow={windowKey} currentMode={mode} />
        <Panel title="Empty pipeline">
          <p className="font-body text-[14px] leading-relaxed text-muted">
            {sinceCutoff
              ? "Try a longer time window to include older pursuits, or add new opportunities."
              : "Create one manually or import a batch from SAM.gov to populate the pipeline."}
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/pipeline/review" className="aur-btn aur-btn-primary">
              + New opportunity
            </Link>
            <Link href="/pipeline/identify?tab=scout&source=sam" className="aur-btn">
              Import from SAM.gov
            </Link>
          </div>
        </Panel>
      </>
    );
  }

  const activeCount = data.active.reduce((s, x) => s + x.count, 0);

  return (
    <>
      <PageHeader
        eyebrow="Pipeline"
        title="Opportunity pipeline"
        subtitle={
          sinceCutoff
            ? `Funnel view across the six active stages — opportunities created in the last ${windowKey} days.`
            : "Funnel view across the six active stages — every opportunity in your tenant."
        }
        actions={headerActions}
        meta={[
          // BL-PIPE-DRILL — each number opens the opportunities behind it.
          {
            label: "In window",
            value: String(data.totalCount),
            href: drillHref(windowKey, null, undefined, mode),
          },
          {
            label: "Active",
            value: String(activeCount),
            accent: activeCount > 0 ? "cobalt" : undefined,
            href: drillHref(windowKey, "active", undefined, mode),
          },
          {
            label: "Win rate",
            href: drillHref(windowKey, "decided", undefined, mode),
            value: data.winRate === null ? "—" : `${data.winRate}%`,
            accent:
              data.winRate !== null && data.winRate >= 40
                ? "emerald"
                : data.winRate !== null && data.winRate >= 20
                  ? "gold"
                  : undefined,
          },
          {
            label: mode === "value" ? "Weighted value" : "Pipeline value",
            value: formatDollars(data.totalWeightedValue),
            href: drillHref(windowKey, "valued", undefined, mode),
          },
        ]}
      />

      <PipelineFilters currentWindow={windowKey} currentMode={mode} />

      {added ? (
        <p role="status" className="mb-3 rounded-md border border-cobalt/30 bg-cobalt/5 px-4 py-2 font-body text-[13px] text-text">
          Added to the pipeline: <Link href={`/opportunities/${added.id}`} className="font-medium hover:underline">{added.title}</Link>, now at {STAGE_LABELS[added.stage]}.
          {/* BL-SCOUT-UNDO-ADD — added by mistake: take it back to Scout. */}
          {addedUndoable ? (
            <>
              {" "}
              <RemoveFromPipelineButton opportunityId={added.id} title={added.title} variant="link" />
            </>
          ) : null}
        </p>
      ) : null}

      <Panel
        title="Stage funnel"
        eyebrow="Entered on the left; each stage's count now and full value; won on the right · below, each stage's first five and the next step"
      >
        <PipelineFunnel data={data} mode={mode} window={windowKey} lists={lists} addedId={added?.id ?? null} movedId={movedId} />
      </Panel>
    </>
  );
}
