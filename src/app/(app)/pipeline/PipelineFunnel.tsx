import Link from "next/link";
import type { ReactNode } from "react";
import type { OpportunityStage } from "@/db/schema";
import { drillHref, type PipelineWindow } from "@/lib/pipeline-drill";
import { movedLabel, pipelineNextStep, pipelineSource, type PipelineListRow } from "@/lib/pipeline-next";
import { StageMoveButton } from "./StageMoveButton";
import { isExpired } from "@/lib/opportunity-expired";
import {
  formatDollars,
  type FunnelData,
  type FunnelStageStat,
} from "./funnel-stats";

/**
 * The pipeline as a funnel.
 *
 * BL-PIPELINE-FUNNEL-H (owner, 2026-12-03, with a reference "Horizontal
 * Funnel" slide): a slim horizontal funnel across the top of the page.
 * On the left, what entered: every opportunity in the window and its full
 * value. Then one segment per active stage, Identified to Submitted,
 * narrowing to the right, each with how many are there now and their full
 * value. On the right, what was won. Under it, two ratios: the value
 * submitted against the value that entered, and selected : submitted :
 * won (selected = reached Qualified and not decided no-bid). Each segment
 * opens its stage's list. Figures sit above and below the shapes, never
 * on the colour, so they read in both themes.
 *
 * BL-PIPELINE-FLOW — below the funnel, each stage's first five
 * opportunities with the button to the next stage, and See all.
 * BL-PIPELINE-COLUMNS — each row in labelled columns: Source, Customer,
 * Issue date and Close date before the button.
 */
/** BL-PIPELINE-COLUMNS — one grid for the labels and every row, from a tablet up. */
const ROW_GRID = "md:grid-cols-[minmax(0,1fr)_9rem_11rem_6rem_6rem_9.5rem] md:gap-x-3";

function dateOnly(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "—";
}

/** A column's value; on a phone it carries its label before it. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="min-w-0 basis-full truncate font-mono text-[11px] text-muted md:basis-auto">
      <span className="uppercase tracking-label text-subtle md:hidden">{label} </span>
      {children}
    </span>
  );
}

const TOP = 100;
const TIP = 34;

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
  const steps = data.active;

  return (
    <div className="flex flex-col gap-6">
      <HorizontalFunnel data={data} steps={steps} won={won} mode={mode} window={window} />

      <div className="flex flex-col gap-4">
        {[...steps, ...(won ? [won] : [])].map((s) => (
          <StageList key={s.key} stat={s} rows={lists[s.key] ?? []} window={window} mode={mode} addedId={addedId} movedId={movedId} />
        ))}
        {/* BL-PIPELINE-FLOW (owner, 2026-12-03): "If it is dropped at a later
            stage, we may have to create another heading only on the pipeline
            page 'Canceled Pursuit.'" — the pursuits decided no-bid. */}
        {noBid && noBid.count > 0 ? (
          <StageList stat={noBid} title="Canceled pursuit" rows={lists.no_bid ?? []} window={window} mode={mode} addedId={null} movedId={null} />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-layer/10 pt-3 font-mono text-[11px] text-muted">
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

function pct(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

function HorizontalFunnel({
  data,
  steps,
  won,
  mode,
  window,
}: {
  data: FunnelData;
  steps: FunnelStageStat[];
  won: FunnelStageStat | undefined;
  mode: "count" | "value";
  window: PipelineWindow;
}) {
  const stepH = (TOP - TIP) / Math.max(1, steps.length);
  const heightAt = (i: number) => TOP - i * stepH;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="overflow-x-auto">
        <div
          className="grid min-w-[640px] items-center gap-x-[3px]"
          style={{ gridTemplateColumns: `minmax(84px,auto) repeat(${steps.length}, minmax(0,1fr)) minmax(84px,auto)` }}
        >
          {/* Row 1: the stage names and how many are there now. */}
          <div className="pb-1 pr-2 text-right font-mono text-[10px] uppercase tracking-label text-muted">Entered</div>
          {steps.map((s) => (
            <Link key={s.key} href={drillHref(window, null, s.key, mode)} className="truncate pb-1 text-center hover:opacity-80" title={`${s.label}: ${s.count} here now, ${s.reached} reached this stage. Open them.`}>
              <span className="block truncate font-mono text-[10px] uppercase tracking-label text-muted">{s.label}</span>
              <span className="font-display text-[18px] font-semibold tabular-nums text-text">{s.count}</span>
            </Link>
          ))}
          <div className="pb-1 pl-2 font-mono text-[10px] uppercase tracking-label text-muted">Won</div>

          {/* Row 2: the shapes. */}
          <div className="flex h-14 items-center justify-end gap-2 pr-2">
            <span className="font-display text-[22px] font-semibold tabular-nums text-text">{data.totalCount}</span>
            <span aria-hidden className="h-14 w-2.5 rounded-full bg-cobalt-400" />
          </div>
          {steps.map((s, i) => {
            const a = heightAt(i);
            const b = heightAt(i + 1);
            const points = [`0,${(100 - a) / 2}`, `100,${(100 - b) / 2}`, `100,${(100 + b) / 2}`, `0,${(100 + a) / 2}`].join(" ");
            return (
              <Link key={s.key} href={drillHref(window, null, s.key, mode)} className="group block h-14" aria-label={`${s.label}: ${s.count} here now. Open them.`}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
                  <polygon points={points} style={{ fill: s.color }} className="transition-opacity group-hover:opacity-80" />
                </svg>
              </Link>
            );
          })}
          <Link href={won ? drillHref(window, null, "won", mode) : "#"} className="flex h-14 items-center gap-2 pl-2 hover:opacity-80" aria-label={`Won: ${data.wonCount}. Open them.`}>
            <svg viewBox="0 0 24 12" className="h-3 w-6 shrink-0" aria-hidden>
              <path d="M0 4h16V0l8 6-8 6V8H0z" style={{ fill: won?.color }} />
            </svg>
            <span className="font-display text-[22px] font-semibold tabular-nums text-text">{data.wonCount}</span>
          </Link>

          {/* Row 3: the full value there now. */}
          <div className="pt-1 pr-2 text-right font-mono text-[11px] tabular-nums text-text">{formatDollars(data.totalValue)}</div>
          {steps.map((s) => (
            <div key={s.key} className="truncate pt-1 text-center font-mono text-[11px] tabular-nums text-muted">
              {formatDollars(s.value)}
            </div>
          ))}
          <div className="pt-1 pl-2 font-mono text-[11px] tabular-nums text-text">{formatDollars(data.wonValue)}</div>
        </div>
      </div>

      <dl className="mt-3 flex flex-wrap justify-center gap-x-8 gap-y-2 border-t border-layer/10 pt-3 font-mono text-[11px] text-muted">
        <div className="flex flex-col items-center gap-x-2 sm:flex-row sm:items-baseline">
          <dt>Submitted of entered</dt>
          <dd className="tabular-nums text-text">
            {formatDollars(data.submittedValue)} of {formatDollars(data.totalValue)} · {pct(data.submittedValue, data.totalValue)}
          </dd>
        </div>
        <div className="flex flex-col items-center gap-x-2 sm:flex-row sm:items-baseline">
          <dt title="Selected: reached Qualified and not decided no-bid. Submitted: reached Submitted (submitted, won or lost).">Selected : submitted : won</dt>
          <dd className="tabular-nums text-text">
            {data.selectedCount} : {data.submittedCount} : {data.wonCount}
            <span className="whitespace-nowrap text-muted"> · {pct(data.wonCount, data.submittedCount)} of submitted won</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function StageList({
  stat: s,
  title,
  rows,
  window,
  mode,
  addedId,
  movedId,
}: {
  stat: FunnelStageStat;
  title?: string;
  rows: PipelineListRow[];
  window: PipelineWindow;
  mode: "count" | "value";
  addedId: string | null;
  movedId: string | null;
}) {
  const seeAll = drillHref(window, null, s.key, mode);
  return (
    <section aria-label={title ?? s.label} className="flex flex-col gap-1">
      <Link href={seeAll} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 hover:opacity-80">
        <span className="aur-tag">
          <span aria-hidden className="inline-block h-1.5 w-1.5 flex-none rotate-45" style={{ backgroundColor: s.color }} />
          {title ?? s.label}
          <span className="ml-1 tabular-nums text-text">{s.count}</span>
        </span>
        <span className="font-mono text-[10px] text-muted">{formatDollars(s.value)}</span>
      </Link>
      {rows.length > 0 ? (
        <ul className="flex flex-col divide-y divide-layer/10 border-l border-layer/10 pl-3">
          {/* BL-PIPELINE-COLUMNS — the columns' labels; on a phone each value carries its own. */}
          <li aria-hidden className={`${ROW_GRID} hidden pb-1 font-mono text-[10px] uppercase tracking-label text-muted md:grid`}>
            <span>Opportunity</span>
            <span>Source</span>
            <span>Customer</span>
            <span>Issue date</span>
            <span>Close date</span>
            <span />
          </li>
          {rows.map((r) => {
            const step = pipelineNextStep(r.stage);
            // BL-PIPELINE-EXPIRED (owner, 2026-12-09: "the button should say EXPIRED") — no move on a passed date.
            const expired = isExpired(r);
            const added = r.id === addedId;
            const moved = r.id === movedId ? movedLabel(r.stage) : null;
            const src = pipelineSource(r);
            return (
              <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 md:grid ${ROW_GRID} ${added || moved ? "bg-cobalt/10 px-2" : ""}`}>
                <span className="flex min-w-0 basis-full flex-wrap items-center gap-x-3 md:basis-auto">
                  <Link href={`/opportunities/${r.id}`} className="min-w-0 truncate font-body text-[13px] text-text hover:underline" title={r.title}>
                    {r.title}
                  </Link>
                  {added ? (
                    <span className="font-mono text-[10px] uppercase tracking-widest text-cobalt">Just added</span>
                  ) : moved ? (
                    <span role="status" className="font-mono text-[10px] uppercase tracking-widest text-cobalt">
                      {moved}
                    </span>
                  ) : null}
                </span>
                <Cell label="Source">
                  {src.href ? (
                    <a href={src.href} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline" title={src.title}>
                      {src.label}
                    </a>
                  ) : (
                    <span title={src.title}>{src.label}</span>
                  )}
                </Cell>
                <Cell label="Customer">
                  <span title={r.agency || undefined}>{r.agency || "—"}</span>
                </Cell>
                <Cell label="Issue date">{dateOnly(r.releaseDate)}</Cell>
                <Cell label="Close date">{dateOnly(r.responseDueDate)}</Cell>
                <span className="flex basis-full pt-1 md:basis-auto md:justify-end md:pt-0">
                  {expired ? (
                    <span className="whitespace-nowrap rounded border border-red/40 bg-red/10 px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-red" title="The close date has passed. It leaves this page 7 days after that date and stays in Opportunities. If the customer moved the date, correct it on the opportunity.">
                      Expired
                    </span>
                  ) : step?.kind === "move" ? (
                    <StageMoveButton opportunityId={r.id} from={r.stage} label={step.label} />
                  ) : step?.kind === "open" ? (
                    <Link href={`/opportunities/${r.id}`} className="aur-btn whitespace-nowrap px-2.5 py-1 text-[12px]">
                      {step.label}
                    </Link>
                  ) : null}
                </span>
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
    </section>
  );
}
