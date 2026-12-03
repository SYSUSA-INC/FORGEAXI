import Link from "next/link";
import type { OpportunityStage } from "@/db/schema";
import { drillHref, type PipelineWindow } from "@/lib/pipeline-drill";
import { movedLabel, pipelineNextStep, type PipelineListRow } from "@/lib/pipeline-next";
import { StageMoveButton } from "./StageMoveButton";
import {
  formatDollars,
  type FunnelData,
  type FunnelStageStat,
} from "./funnel-stats";

/**
 * The pipeline as a funnel (BL-PIPE-FUNNEL): one band per stage,
 * Identified at the top down to Won at the tip, with the stage's label
 * beside it. The bands narrow in even steps (the shape is the funnel,
 * not a chart); the numbers live in the labels: how many reached the
 * stage, the share of the previous stage that did, and how many sit
 * there now. A lost bid counts as having reached Submitted; a no-bid as
 * having left at Qualification (the same rule as Reports). Clicking a
 * band opens the dashboard filtered to that stage, in the page's window.
 *
 * BL-PIPELINE-FLOW (owner, 2026-12-03) — beside each band, the stage's
 * first five opportunities, each with the button to the next stage
 * ("Move to Evaluate" on Identified, and so on), and "See all" when
 * there are more. The band grows with its list.
 *
 * Server component: the count/value toggle lives in PipelineFilters and
 * only changes the figure shown beside each segment.
 */
const SEG_H = 40;
/** Top and tip widths of the funnel, as a share of the drawing. */
const TOP_PCT = 100;
const TIP_PCT = 22;

export function PipelineFunnel({
  data,
  mode,
  window = "all",
  lists = {},
  addedId = null,
  movedId = null,
}: {
  data: FunnelData;
  mode: "count" | "value";
  /** The page's time window, kept when a stage opens its list (BL-PIPE-DRILL). */
  window?: PipelineWindow;
  /** BL-PIPELINE-FLOW — each stage's first opportunities. */
  lists?: Partial<Record<OpportunityStage, PipelineListRow[]>>;
  /** The opportunity just added from Scout, marked in its stage's list. */
  addedId?: string | null;
  /** The opportunity just moved a stage on: marked "Moved to …" where it now sits. */
  movedId?: string | null;
}) {
  const won = data.closed.find((s) => s.key === "won");
  const lost = data.closed.find((s) => s.key === "lost");
  const noBid = data.closed.find((s) => s.key === "no_bid");
  const steps: FunnelStageStat[] = won ? [...data.active, won] : data.active;
  const stepW = (TOP_PCT - TIP_PCT) / Math.max(1, steps.length);
  const widthAt = (i: number) => TOP_PCT - i * stepW;

  return (
    <div className="flex flex-col">
      {steps.map((s, i) => {
        const prev = steps[i - 1];
        const next = steps[i + 1];
        const top = widthAt(i);
        // The last band comes to a point.
        const bottom = next ? widthAt(i + 1) : 0;
        const points = [
          `${50 - top / 2},0`,
          `${50 + top / 2},0`,
          `${50 + bottom / 2},${SEG_H}`,
          `${50 - bottom / 2},${SEG_H}`,
        ].join(" ");
        // Each band in its stage's own colour, the same one as its label's diamond.
        const fill = s.color;
        const figure =
          mode === "value"
            ? formatDollars(s.weightedValue)
            : `${s.count} here now`;
        const rows = lists[s.key] ?? [];
        const seeAll = drillHref(window, null, s.key, mode);
        return (
          <div
            key={s.key}
            className="grid grid-cols-[88px_minmax(0,1fr)] items-stretch gap-3 px-1 py-[1px] md:grid-cols-[280px_minmax(0,1fr)] md:gap-4"
          >
            <Link
              href={seeAll}
              className="group flex min-h-10 transition-colors hover:bg-cobalt-400/[0.06]"
              title={`${s.label}: ${s.reached} reached this stage. Open them.`}
            >
              <svg
                viewBox={`0 0 100 ${SEG_H}`}
                preserveAspectRatio="none"
                className="h-full min-h-10 w-full"
                aria-hidden
              >
                <polygon
                  points={points}
                  style={{ fill }}
                  className="transition-opacity group-hover:opacity-80"
                />
                {/* A light rim along the top edge gives the band some depth. */}
                <ellipse
                  cx="50"
                  cy="0"
                  rx={top / 2}
                  ry="3"
                  fill="rgb(255 255 255 / 0.28)"
                />
              </svg>
            </Link>
            <div className="flex min-w-0 flex-col gap-1 py-1.5">
              <Link
                href={seeAll}
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 hover:opacity-80"
              >
                <span className="aur-tag">
                  <span
                    aria-hidden
                    className="inline-block h-1.5 w-1.5 flex-none rotate-45"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                  <span className="ml-1 tabular-nums text-text">{s.reached}</span>
                </span>
                <span className="font-mono text-[10px] text-muted">
                  {s.conversion !== null && prev
                    ? `${Math.round(s.conversion * 100)}% of ${prev.label}`
                    : "reached"}
                  {" · "}
                  {figure}
                </span>
              </Link>
              {rows.length > 0 ? (
                <ul className="flex flex-col divide-y divide-layer/10 border-l border-layer/10 pl-3">
                  {rows.map((r) => {
                    const step = pipelineNextStep(r.stage);
                    const added = r.id === addedId;
                    const moved = r.id === movedId ? movedLabel(r.stage) : null;
                    return (
                      <li
                        key={r.id}
                        className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 ${added || moved ? "bg-cobalt/10 px-2" : ""}`}
                      >
                        <Link
                          href={`/opportunities/${r.id}`}
                          className="min-w-0 flex-1 truncate font-body text-[13px] text-text hover:underline"
                          title={r.title}
                        >
                          {r.title}
                        </Link>
                        {added ? (
                          <span className="font-mono text-[10px] uppercase tracking-widest text-cobalt">
                            Just added
                          </span>
                        ) : moved ? (
                          <span role="status" className="font-mono text-[10px] uppercase tracking-widest text-cobalt">
                            {moved}
                          </span>
                        ) : null}
                        <span className="hidden max-w-[12rem] truncate font-mono text-[11px] text-muted md:inline">
                          {r.agency || "—"}
                        </span>
                        <span className="font-mono text-[11px] text-muted">
                          {r.responseDueDate ? `due ${r.responseDueDate.slice(0, 10)}` : "no due date"}
                        </span>
                        {step?.kind === "move" ? (
                          <StageMoveButton opportunityId={r.id} from={r.stage} label={step.label} />
                        ) : step?.kind === "open" ? (
                          <Link
                            href={`/opportunities/${r.id}`}
                            className="aur-btn whitespace-nowrap px-2.5 py-1 text-[12px]"
                          >
                            {step.label}
                          </Link>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {s.count > rows.length ? (
                <Link href={seeAll} className="aur-link self-start font-mono text-[11px]">
                  See all {s.count} →
                </Link>
              ) : null}
            </div>
          </div>
        );
      })}

      {/* BL-PIPELINE-FLOW (owner, 2026-12-03): "If it is dropped at a later
          stage, we may have to create another heading only on the pipeline
          page 'Canceled Pursuit.'" — the pursuits decided no-bid. */}
      {noBid && noBid.count > 0 ? (
        <section aria-label="Canceled pursuit" className="mt-4 border-t border-layer/10 pt-3">
          <h3 className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-label text-muted">
            Canceled pursuit <span className="tabular-nums text-text">{noBid.count}</span>
          </h3>
          <ul className="mt-1 flex flex-col divide-y divide-layer/10">
            {(lists.no_bid ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                <Link href={`/opportunities/${r.id}`} className="min-w-0 flex-1 truncate font-body text-[13px] text-text hover:underline" title={r.title}>
                  {r.title}
                </Link>
                <span className="hidden max-w-[12rem] truncate font-mono text-[11px] text-muted md:inline">{r.agency || "—"}</span>
              </li>
            ))}
          </ul>
          {noBid.count > (lists.no_bid ?? []).length ? (
            <Link href={drillHref(window, null, "no_bid", mode)} className="aur-link font-mono text-[11px]">
              See all {noBid.count} →
            </Link>
          ) : null}
        </section>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-layer/10 pt-3 font-mono text-[11px] text-muted">
        <span>
          Win rate{" "}
          <span className="tabular-nums text-text">
            {data.winRate !== null ? `${data.winRate}%` : "—"}
          </span>
        </span>
        {[won, lost, noBid].map((s) =>
          s ? (
            <Link
              key={s.key}
              href={drillHref(window, null, s.key, mode)}
              className="hover:text-text"
            >
              {s.label.toLowerCase()}{" "}
              <span className="tabular-nums text-text">{s.count}</span>
            </Link>
          ) : null,
        )}
        <Link
          href="/intelligence/losses"
          className="ml-auto text-accent hover:underline"
        >
          Lessons from lost bids →
        </Link>
      </div>
    </div>
  );
}
