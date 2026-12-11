"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import type { OpportunityStage } from "@/db/schema";
import { SendForReviewButton } from "./[id]/review/SendForReviewButton";
import { formatDollarRange, formatDollars, parseDollars } from "@/lib/money";
import { StageWidget, spellOutStageCode } from "./StageWidget";
import { formatDueProximity, type StageStat } from "./stage-stats";
import { THEME, withAlpha } from "@/lib/theme-colors";
import { EXPIRED_KEY } from "@/lib/opportunity-expired";
import { SourceLink } from "@/components/opportunities/SourceLink";

type Opp = {
  id: string;
  title: string;
  agency: string;
  stage: OpportunityStage;
  stageLabel: string;
  stageColor: string;
  /** BL-EVAL-EXPIRED — its response date has passed: listed under Expired, not under its stage. */
  expired: boolean;
  solicitationNumber: string;
  /** BL-OPP-SOURCE — where it came from, and the link back. */
  source: string;
  sourceUrl: string;
  valueLow: string;
  valueHigh: string;
  responseDueDate: string | null;
  pWin: number;
  owner: { userId: string; name: string | null; email: string } | null;
  updatedAt: string;
  /** BL-PIPE-DRILL — PWin × midpoint, shown when opened from "Pipeline value". */
  weightedValue?: number | null;
  /**
   * BL-CAP-MATRIX — the capability questionnaire's coverage, on the
   * Qualified list only: undefined elsewhere, null when the opportunity
   * has no questionnaire.
   */
  capability?: { coverage: number | null; partnerNeeded: boolean; answered: number; total: number } | null;
};

/** A stage tile, the Expired tile, or everything. */
type StageFilter = OpportunityStage | "all" | typeof EXPIRED_KEY;

/** Whether a row belongs under the tile picked: a stage holds its live rows only, Expired the rest. */
function underTile(o: Opp, f: StageFilter): boolean {
  if (f === "all") return true;
  if (f === EXPIRED_KEY) return o.expired;
  return o.stage === f && !o.expired;
}

type StageConfig = {
  key: OpportunityStage;
  label: string;
  shortLabel: string;
  color: string;
};

export function OpportunitiesClient({
  opportunities,
  stageStats,
  stages,
  initialStageFilter = "all",
  drill = null,
}: {
  opportunities: Opp[];
  /** Map of stage key → server-aggregated stats. Missing keys = zero. */
  stageStats: Record<string, StageStat>;
  stages: StageConfig[];
  /** Pre-applied stage filter from URL (?stage=capture). Used when
   *  drilled into from the Command Center tiles. */
  initialStageFilter?: StageFilter;
  /** BL-PIPE-DRILL — opened from a pipeline number: what the list holds, and the way back. */
  drill?: { summary: string; backHref: string } | null;
}) {
  const [filter, setFilter] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>(initialStageFilter);

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (!underTile(o, stageFilter)) return false;
      if (!f) return true;
      return (
        o.title.toLowerCase().includes(f) ||
        o.agency.toLowerCase().includes(f) ||
        o.solicitationNumber.toLowerCase().includes(f) ||
        (o.owner?.name ?? "").toLowerCase().includes(f) ||
        (o.owner?.email ?? "").toLowerCase().includes(f)
      );
    });
  }, [opportunities, filter, stageFilter]);

  const total = opportunities.length;
  const captureCount =
    (stageStats.identified?.count ?? 0) +
    (stageStats.sources_sought?.count ?? 0) +
    (stageStats.qualification?.count ?? 0) +
    (stageStats.capture?.count ?? 0);
  const proposalCount =
    (stageStats.pre_proposal?.count ?? 0) +
    (stageStats.writing?.count ?? 0) +
    (stageStats.submitted?.count ?? 0);
  const wonCount = stageStats.won?.count ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Capture"
        title="Opportunities"
        subtitle="Track opportunities from identification through submission."
        actions={
          <>
            <Link href="/pipeline/identify?tab=scout&source=sam" className="aur-btn aur-btn-ghost">
              Import from SAM.gov
            </Link>
            <Link href="/pipeline/review" className="aur-btn aur-btn-primary">
              + New opportunity
            </Link>
          </>
        }
        meta={[
          { label: "Total", value: String(total) },
          { label: "In capture", value: String(captureCount) },
          { label: "In proposal", value: String(proposalCount) },
          {
            label: "Won",
            value: String(wonCount),
            accent: wonCount ? "emerald" : undefined,
          },
        ]}
      />

      {drill ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cobalt/30 bg-cobalt/[0.06] px-4 py-3">
          <p className="font-body text-[13px] text-text">
            {drill.summary}
            {/* The stage part follows the tile picked below (a funnel stage opens with it picked). */}
            {stageFilter !== "all" ? ` ${stageFilter === EXPIRED_KEY ? "Expired" : `In ${stages.find((s) => s.key === stageFilter)?.label ?? stageFilter}`}: ${opportunities.filter((o) => underTile(o, stageFilter)).length}.` : ""}
          </p>
          <span className="flex items-center gap-3 font-mono text-[11px]">
            <Link href={drill.backHref} className="aur-link">
              Back to the pipeline
            </Link>
            <Link href="/opportunities" className="text-muted underline">
              Show all opportunities
            </Link>
          </span>
        </div>
      ) : null}

      {/* Widget grid: 10 stages, click to filter. The "All" tile is
          a sibling so the click target for "no filter" is consistent
          in style with the rest. */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => setStageFilter("all")}
          aria-pressed={stageFilter === "all"}
          className={`flex flex-col gap-2 rounded-lg border bg-layer/[0.02] p-3 text-left transition-colors ${
            stageFilter === "all"
              ? "border-2 border-layer/40 bg-layer/[0.06]"
              : "border-layer/10 hover:border-layer/30"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="rounded-sm border border-layer/15 bg-layer/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-label text-muted">
              All
            </div>
            <div className="font-display text-2xl font-semibold leading-none tabular-nums text-text">
              {total}
            </div>
          </div>
          <div className="font-display text-[14px] font-semibold text-text leading-tight">
            Everything
          </div>
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">
            All stages
          </div>
        </button>

        {stages.map((s) => {
          const stat = stageStats[s.key] ?? {
            count: 0,
            soonestDue: null,
            pastDueCount: 0,
            totalValueLow: 0,
            totalValueHigh: 0,
          };
          const dueDate = stat.soonestDue ? new Date(stat.soonestDue) : null;
          return (
            <StageWidget
              key={s.key}
              shortLabel={s.shortLabel}
              descriptiveLabel={spellOutStageCode(s.shortLabel)}
              spellOut={s.label}
              count={stat.count}
              color={s.color}
              dueProximity={formatDueProximity(dueDate)}
              pastDueCount={stat.pastDueCount}
              valueRange={formatDollarRange(
                stat.totalValueLow,
                stat.totalValueHigh,
              )}
              active={stageFilter === s.key}
              onClick={() => setStageFilter(s.key)}
            />
          );
        })}

        {/* BL-EVAL-EXPIRED — response date passed: counted here, not at the stage. */}
        <StageWidget
          shortLabel="Exp"
          descriptiveLabel="Response date passed"
          spellOut="Expired"
          count={stageStats[EXPIRED_KEY]?.count ?? 0}
          color={THEME.red}
          dueProximity={null}
          pastDueCount={0}
          valueRange={formatDollarRange(stageStats[EXPIRED_KEY]?.totalValueLow ?? 0, stageStats[EXPIRED_KEY]?.totalValueHigh ?? 0)}
          active={stageFilter === EXPIRED_KEY}
          onClick={() => setStageFilter(EXPIRED_KEY)}
        />
      </div>

      <Panel
        title={
          stageFilter === "all"
            ? "All opportunities"
            : stageFilter === EXPIRED_KEY
              ? "Expired · Response date passed"
            : `${spellOutStageCode(
                stages.find((s) => s.key === stageFilter)?.shortLabel ?? "",
              )} · ${stages.find((s) => s.key === stageFilter)?.label ?? ""}`
        }
        eyebrow={`${filtered.length} of ${total}`}
        actions={
          <input
            className="aur-input w-64 text-[12px]"
            placeholder="Search title, agency, owner…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        }
      >
        {stageFilter === EXPIRED_KEY ? (
          <p className="mb-2 font-body text-[13px] leading-[1.5] text-muted">
            The response date of these has passed, so they have left their stage. Nothing is deleted. If the customer moved the date, correct it on the opportunity and it returns to its stage by itself.
          </p>
        ) : null}
        {filtered.length === 0 ? (
          <div className="font-mono text-[11px] text-muted">
            No opportunities match.
          </div>
        ) : (
          <div role="table" aria-label="Opportunities">
            {/* BL-DASHBOARD-VISUAL (owner, 2026-12-05) — one column per field, headed Owner, Status, Value, Due, Next step. */}
            <div role="row" className={`hidden gap-3 border-b border-layer/15 px-1 pb-2 font-mono text-[10px] uppercase tracking-label text-muted md:grid ${columnsFor(filtered[0]!)}`}>
              <span role="columnheader">Opportunity</span>
              <span role="columnheader">Owner</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">{filtered[0]!.weightedValue != null ? "Weighted" : "Value"}</span>
              {filtered[0]!.capability !== undefined ? <span role="columnheader">Coverage</span> : null}
              <span role="columnheader">Due</span>
              <span role="columnheader">Next step</span>
            </div>
            <div className="flex flex-col divide-y divide-layer/10">
              {filtered.map((o) => (
                <OppRow key={o.id} o={o} />
              ))}
            </div>
          </div>
        )}
      </Panel>
    </>
  );
}

/** The list's column template: the same for the header and every row, so the fields line up. */
function columnsFor(o: Opp): string {
  return o.capability === undefined
    ? "md:grid-cols-[minmax(0,1fr)_9rem_8.5rem_9rem_7.5rem_9rem]"
    : "md:grid-cols-[minmax(0,1fr)_9rem_8.5rem_9rem_6rem_7.5rem_9rem]";
}

/** A cell's own label, shown only on a phone where there is no header row. */
function CellLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-muted md:hidden">{children}</div>;
}

function OppRow({ o }: { o: Opp }) {
  const valueRange = formatDollarRange(parseDollars(o.valueLow), parseDollars(o.valueHigh)) ?? "—";
  const due = o.responseDueDate ? new Date(o.responseDueDate).toLocaleDateString() : null;

  return (
    <div role="row" className={`grid grid-cols-2 items-center gap-3 px-1 py-3 transition-colors hover:bg-cobalt-400/[0.06] ${columnsFor(o)}`}>
      <div role="cell" className="col-span-2 min-w-0 md:col-span-1">
        <Link href={`/opportunities/${o.id}`} className="block truncate font-display text-[14px] font-semibold text-text hover:underline">
          {o.title}
        </Link>
        <div className="mt-0.5 flex min-w-0 items-baseline gap-1 font-mono text-[10px] uppercase tracking-label text-muted">
          <span className="truncate">
            {o.agency || "—"}
            {o.solicitationNumber ? ` · ${o.solicitationNumber}` : ""}
          </span>
          {o.sourceUrl ? <span aria-hidden="true">·</span> : null}
          <SourceLink source={o.source} url={o.sourceUrl} className="shrink-0" />
        </div>
      </div>
      <div role="cell" className="min-w-0 font-mono text-[11px]">
        <CellLabel>Owner</CellLabel>
        <div className="truncate text-text">{o.owner ? (o.owner.name ?? o.owner.email) : <span className="text-muted">Unassigned</span>}</div>
      </div>
      <div role="cell">
        <span
          className="inline-block max-w-full truncate rounded-md px-2 py-1 font-mono text-[10px] uppercase tracking-label"
          style={{
            color: o.stageColor,
            backgroundColor: withAlpha(o.stageColor, 0.1),
            border: `1px solid ${withAlpha(o.stageColor, 0.25)}`,
          }}
        >
          {o.stageLabel}
        </span>
      </div>
      <div role="cell" className="font-mono text-[11px] tabular-nums">
        <CellLabel>{o.weightedValue != null ? "Weighted" : "Value"}</CellLabel>
        <div className="text-text" title={o.weightedValue != null ? `PWin ${o.pWin}% × the middle of ${valueRange}` : undefined}>
          {o.weightedValue != null ? formatDollars(o.weightedValue) : valueRange}
        </div>
      </div>
      {o.capability !== undefined ? <CoverageCell c={o.capability} /> : null}
      <div role="cell" className="font-mono text-[11px] tabular-nums">
        <CellLabel>Due</CellLabel>
        <div className={o.expired ? "text-red" : due ? "text-text" : "text-muted"}>
          {due ?? "—"}
          {o.expired ? " · expired" : ""}
        </div>
      </div>
      <div role="cell" className="col-span-2 md:col-span-1">
        <SendForReviewButton opportunityId={o.id} />
      </div>
    </div>
  );
}

/** The Qualified list's coverage figure: the questionnaire's confirmed answers, or a dash without one. */
function CoverageCell({ c }: { c: NonNullable<Opp["capability"]> | null }) {
  if (!c || c.coverage === null) {
    return (
      <div role="cell" className="font-mono text-[11px] text-muted" title={c ? "Capability matrix built, nothing answered yet" : "No capability matrix yet"}>
        <CellLabel>Coverage</CellLabel>
        <div className="text-muted">—</div>
      </div>
    );
  }
  return (
    <div role="cell" className="font-mono text-[11px] text-muted" title={`${c.answered} of ${c.total} required capabilities answered`}>
      <CellLabel>Coverage</CellLabel>
      <div className={c.partnerNeeded ? "text-brass" : "text-text"}>
        {Math.round(c.coverage * 100)}%{c.partnerNeeded ? " · partner" : ""}
      </div>
    </div>
  );
}
