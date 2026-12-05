import Link from "next/link";
import { formatDollarRange } from "@/lib/money";
import { STAGES } from "@/lib/opportunity-types";
import { EXPIRED_KEY } from "@/lib/opportunity-expired";
import {
  formatDueProximity,
  spellOutStageCode,
  type StageStat,
} from "./opportunities/stage-stats";
import { withAlpha } from "@/lib/theme-colors";

/**
 * Read-only counterpart to the StageWidget grid on /opportunities.
 * Same visuals, same data (both pages source from
 * `getOrganizationSnapshot()` so the numbers can never disagree —
 * that's the whole point of BL-7), but each tile NAVIGATES instead
 * of filtering. The Command Center is for at-a-glance read; the
 * dashboard is for filter + drill-in.
 *
 * Server component — no state. The dashboard's filterable variant
 * stays a client component because of `useState` for the active
 * stage filter; here we don't need any of that.
 */
export function CommandCenterStageGrid({
  stageStats,
}: {
  stageStats: Record<string, StageStat>;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {/* Slot 0: navigate to the dashboard with no filter. */}
      <Link
        href="/opportunities"
        className="flex flex-col gap-2 rounded-lg border border-layer/10 bg-layer/[0.02] p-3 text-left transition-colors hover:border-layer/30"
      >
        <div className="flex items-center justify-between">
          <div className="rounded-sm border border-layer/15 bg-layer/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-label text-muted">
            All
          </div>
          <span aria-hidden className="text-muted">→</span>
        </div>
        <div className="font-display text-[14px] font-semibold text-text leading-tight">
          Open dashboard
        </div>
        <div className="font-mono text-[10px] uppercase tracking-label text-muted">
          Drill into the pipeline
        </div>
      </Link>

      {STAGES.map((s) => {
        const stat = stageStats[s.key] ?? {
          count: 0,
          soonestDue: null,
          pastDueCount: 0,
          totalValueLow: 0,
          totalValueHigh: 0,
        };
        const dueDate = stat.soonestDue ? new Date(stat.soonestDue) : null;
        const dueProximity = formatDueProximity(dueDate);
        const valueRange = formatDollarRange(
          stat.totalValueLow,
          stat.totalValueHigh,
        );
        const spellOut = spellOutStageCode(s.shortLabel);

        return (
          <Link
            key={s.key}
            href={`/opportunities?stage=${s.key}`}
            className="group flex flex-col gap-2 rounded-lg border border-layer/10 bg-layer/[0.02] p-3 text-left transition-colors hover:border-layer/30"
          >
            <div className="flex items-center justify-between">
              <div
                className="rounded-sm px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-label"
                style={{
                  color: s.color,
                  backgroundColor: withAlpha(s.color, 0.1),
                  border: `1px solid ${withAlpha(s.color, 0.25)}`,
                }}
              >
                {s.shortLabel}
              </div>
              <div
                className={`font-display text-2xl font-semibold leading-none tabular-nums ${stat.count > 0 ? "text-text" : "text-muted"}`}
              >
                {stat.count}
              </div>
            </div>

            <div className="flex flex-col">
              <div className="font-display text-[14px] font-semibold text-text leading-tight">
                {spellOut}
              </div>
              <div className="font-mono text-[10px] uppercase tracking-label text-muted">
                {s.label}
              </div>
            </div>

            <div className="mt-auto flex flex-col gap-1 font-mono text-[10px]">
              {valueRange ? (
                <span
                  className="font-display text-[12px] font-medium tabular-nums text-text"
                  title="Sum of opportunity value low–high across this stage"
                >
                  {valueRange}
                </span>
              ) : null}
              {stat.pastDueCount > 0 ? (
                <span className="inline-flex items-center gap-1 text-rose">
                  <span aria-hidden>●</span>
                  {stat.pastDueCount} past due
                </span>
              ) : null}
              {dueProximity ? (
                <span className="text-amber-200">{dueProximity}</span>
              ) : stat.count > 0 && !valueRange ? (
                <span className="text-subtle">no upcoming due dates</span>
              ) : null}
            </div>
          </Link>
        );
      })}

      {/* BL-EVAL-EXPIRED — the opportunities whose response date has passed, counted here and not at their stage. */}
      <Link
        href={`/opportunities?stage=${EXPIRED_KEY}`}
        className="flex flex-col gap-2 rounded-lg border border-layer/10 bg-layer/[0.02] p-3 text-left transition-colors hover:border-layer/30"
      >
        <div className="flex items-center justify-between">
          <div className="rounded-sm border border-red/25 bg-red/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-label text-red">
            Exp
          </div>
          <div className={`font-display text-2xl font-semibold leading-none tabular-nums ${(stageStats[EXPIRED_KEY]?.count ?? 0) > 0 ? "text-text" : "text-muted"}`}>
            {stageStats[EXPIRED_KEY]?.count ?? 0}
          </div>
        </div>
        <div className="flex flex-col">
          <div className="font-display text-[14px] font-semibold text-text leading-tight">Expired</div>
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">Response date passed</div>
        </div>
      </Link>
    </div>
  );
}
