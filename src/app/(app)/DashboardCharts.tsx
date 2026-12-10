import Link from "next/link";
import { pipelineHrefForStage } from "@/lib/lifecycle";
import type { OpportunityStage } from "@/db/schema";
import { Panel } from "@/components/ui/Panel";
import { STAGE_CHART_KEYS, type DeadlineDot, type MonthBar, type Outcomes, type ValueSlice } from "@/lib/dashboard-charts";
import { formatDollarRange, formatDollars } from "@/lib/money";
import { EXPIRED_KEY } from "@/lib/opportunity-expired";
import { STAGE_COLORS, STAGE_LABELS } from "@/lib/opportunity-types";
import { THEME, withAlpha } from "@/lib/theme-colors";
import type { StageStat } from "./opportunities/stage-stats";

/**
 * BL-DASHBOARD-VISUAL — the Dashboard's pictures. Server components:
 * plain HTML marks coloured by the stage colours (the status families of
 * docs/DESIGN_SYSTEM.md §4), each with a text twin so nothing is read by
 * colour alone. Every mark that stands for opportunities opens them.
 */

const colorOf = (key: string) => (key === EXPIRED_KEY ? THEME.red : STAGE_COLORS[key as OpportunityStage] ?? THEME.subtle);
const labelOf = (key: string) => (key === EXPIRED_KEY ? "Expired" : STAGE_LABELS[key as OpportunityStage] ?? key);
const EMPTY: StageStat = { count: 0, soonestDue: null, pastDueCount: 0, totalValueLow: 0, totalValueHigh: 0 };

/** One bar per live stage (and Expired): how many sit there, their value, and a past-due flag. A row opens the list filtered to it. */
export function StageBarsPanel({ stageStats }: { stageStats: Record<string, StageStat> }) {
  const rows = STAGE_CHART_KEYS.map((key) => ({ key, stat: stageStats[key] ?? EMPTY }));
  const max = Math.max(1, ...rows.map((r) => r.stat.count));
  const total = rows.filter((r) => r.key !== EXPIRED_KEY).reduce((n, r) => n + r.stat.count, 0);
  return (
    <Panel
      title="Pipeline by stage"
      eyebrow={`${total} live ${total === 1 ? "pursuit" : "pursuits"}`}
      actions={
        <Link href="/pipeline" className="font-mono text-[10px] uppercase tracking-widest text-accent hover:underline">
          Open pipeline →
        </Link>
      }
    >
      <ul className="flex flex-col gap-1">
        {rows.map(({ key, stat }) => {
          const value = formatDollarRange(stat.totalValueLow, stat.totalValueHigh);
          return (
            <li key={key}>
              <Link
                href={pipelineHrefForStage(key)}
                className="group grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-layer/[0.04] sm:grid-cols-[8rem_1fr_9rem]"
                aria-label={`${labelOf(key)}: ${stat.count}${value ? `, ${value}` : ""}${stat.pastDueCount ? `, ${stat.pastDueCount} past due` : ""}`}
              >
                <span className="truncate font-body text-[13px] text-text">{labelOf(key)}</span>
                <span className="flex items-center gap-2">
                  <span
                    className="block h-4 rounded-r-[4px] transition-[filter] group-hover:brightness-110"
                    style={{ width: stat.count ? `${Math.max(3, (stat.count / max) * 100)}%` : "0", background: colorOf(key) }}
                  />
                  <span className="font-mono text-[12px] font-semibold tabular-nums text-text">{stat.count}</span>
                </span>
                <span className="text-right font-mono text-[11px] tabular-nums text-muted">
                  {stat.pastDueCount ? <span className="mr-2 text-red">{stat.pastDueCount} past due</span> : null}
                  <span className="hidden sm:inline">{value ?? "—"}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const PAST = 14;
const AHEAD = 90;
const span = PAST + AHEAD;
const pos = (days: number) => ((days + PAST) / span) * 100;

/** Stack dots that would touch into lanes, at most `lanes` deep. */
function laneOf(dots: readonly DeadlineDot[], lanes = 4): number[] {
  const lastDay: number[] = [];
  return dots.map((d) => {
    let lane = lastDay.findIndex((day) => d.days - day >= 3);
    if (lane === -1) lane = lastDay.length < lanes ? lastDay.length : lastDay.indexOf(Math.min(...lastDay));
    lastDay[lane] = d.days;
    return lane;
  });
}

function whenText(days: number): string {
  if (days === 0) return "due today";
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} overdue`;
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}

/** The next 90 days of response dates (and the last 14 overdue), one dot per pursuit, coloured by stage; the five nearest listed under it. */
export function DeadlinesPanel({ dots }: { dots: DeadlineDot[] }) {
  const lanes = laneOf(dots);
  const height = 28 + (Math.max(0, ...lanes) + 1) * 18;
  const stages = Array.from(new Set(dots.map((d) => d.stage)));
  const upcoming = dots.filter((d) => d.days >= 0).slice(0, 5);
  const overdue = dots.filter((d) => d.days < 0).length;
  return (
    <Panel title="Deadlines ahead" eyebrow={dots.length ? `${dots.length - overdue} in the next ${AHEAD} days${overdue ? ` · ${overdue} overdue` : ""}` : `Next ${AHEAD} days`}>
      {dots.length === 0 ? (
        <p className="font-body text-[13px] text-muted">No response dates in the next {AHEAD} days.</p>
      ) : (
        <>
          <div className="relative w-full" style={{ height }}>
            <div className="absolute inset-y-0 left-0 rounded-l-md" style={{ width: `${pos(0)}%`, background: withAlpha(THEME.red, 0.06) }} aria-hidden />
            <div className="absolute inset-x-0 bottom-5 h-px bg-layer/15" aria-hidden />
            {[0, 30, 60, 90].map((t) => (
              <div key={t} className="absolute bottom-0 -translate-x-1/2 font-mono text-[10px] text-subtle" style={{ left: `${pos(t)}%` }} aria-hidden>
                {t === 0 ? "Today" : `${t}d`}
              </div>
            ))}
            <div className="absolute top-0 bottom-5 w-px bg-layer/40" style={{ left: `${pos(0)}%` }} aria-hidden />
            {dots.map((d, i) => (
              <Link
                key={d.id}
                href={`/opportunities/${d.id}`}
                className="group absolute -translate-x-1/2 rounded-full p-1"
                style={{ left: `${pos(d.days)}%`, bottom: 20 + 4 + lanes[i]! * 18 }}
                aria-label={`${d.title}, ${labelOf(d.stage)}, ${d.date}, ${whenText(d.days)}`}
              >
                <span className="block h-2.5 w-2.5 rounded-full ring-2 ring-paper" style={{ background: d.days < 0 ? THEME.red : colorOf(d.stage) }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-56 -translate-x-1/2 rounded-md border border-layer/15 bg-paper p-2 text-left shadow-lg group-hover:block group-focus-visible:block">
                  <span className="block font-body text-[12px] font-medium leading-snug text-text">{d.title}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted">
                    {labelOf(d.stage)} · {d.date} · {whenText(d.days)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
          {stages.length > 1 ? (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
              {stages.map((s) => (
                <span key={s} className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-label text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: colorOf(s) }} aria-hidden />
                  {labelOf(s)}
                </span>
              ))}
            </div>
          ) : null}
          {upcoming.length ? (
            <ul className="mt-3 divide-y divide-layer/10 border-t border-layer/10">
              {upcoming.map((d) => (
                <li key={d.id} className="flex items-baseline justify-between gap-3 py-1.5">
                  <Link href={`/opportunities/${d.id}`} className="min-w-0 truncate font-body text-[13px] text-text hover:text-accent">
                    {d.title}
                  </Link>
                  <span className={`shrink-0 font-mono text-[11px] tabular-nums ${d.days <= 7 ? "text-red" : "text-muted"}`}>{whenText(d.days)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </Panel>
  );
}

/** The win rate in large type, and won / lost / no bid as one split bar with a legend. */
export function OutcomesPanel({ o }: { o: Outcomes }) {
  const total = o.won + o.lost + o.noBid;
  const parts = [
    { key: "won", label: "Won", n: o.won, color: THEME.green },
    { key: "lost", label: "Lost", n: o.lost, color: THEME.red },
    { key: "no_bid", label: "No bid", n: o.noBid, color: THEME.subtle },
  ];
  return (
    <Panel title="Outcomes" eyebrow={total ? `${total} decided` : "Nothing decided yet"}>
      {total === 0 ? (
        <p className="font-body text-[13px] text-muted">Wins and losses appear here once a pursuit is closed.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-4xl font-semibold tabular-nums text-text">{o.winRate === null ? "—" : `${o.winRate}%`}</span>
            <span className="font-mono text-[11px] uppercase tracking-label text-muted">win rate</span>
          </div>
          <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(", ")}>
            {parts.filter((p) => p.n > 0).map((p) => (
              <span key={p.key} className="h-full" style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {parts.map((p) => (
              <Link key={p.key} href={pipelineHrefForStage(p.key)} className="flex items-center gap-1.5 font-mono text-[11px] text-muted hover:text-text">
                <span className="h-2 w-2 rounded-full" style={{ background: p.color }} aria-hidden />
                {p.label} <span className="tabular-nums text-text">{p.n}</span>
              </Link>
            ))}
          </div>
          <p className="font-mono text-[11px] text-muted">
            Value won <span className="text-text">{formatDollars(o.wonValue)}</span> · value lost <span className="text-text">{formatDollars(o.lostValue)}</span>
          </p>
        </div>
      )}
    </Panel>
  );
}

/** A donut of the live pipeline's value by stage, the total in its middle, a legend with each share. */
export function ValueDonutPanel({ slices }: { slices: ValueSlice[] }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  const GAP = slices.length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <Panel title="Pipeline value by stage" eyebrow={total ? `${formatDollars(total)} live` : "No values yet"}>
      {total === 0 ? (
        <p className="font-body text-[13px] text-muted">Add a value range to your opportunities to see where the money sits.</p>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0 -rotate-90" role="img" aria-label={slices.map((s) => `${labelOf(s.key)} ${formatDollars(s.value)}`).join(", ")}>
            <circle cx="70" cy="70" r={R} fill="none" stroke={withAlpha(THEME.layer, 0.06)} strokeWidth="18" />
            {slices.map((s) => {
              const len = (s.value / total) * C;
              const dash = Math.max(0, len - GAP);
              const el = (
                <circle key={s.key} cx="70" cy="70" r={R} fill="none" stroke={colorOf(s.key)} strokeWidth="18" strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={-offset}>
                  <title>{`${labelOf(s.key)}: ${formatDollars(s.value)} (${Math.round((s.value / total) * 100)}%, ${s.count} ${s.count === 1 ? "pursuit" : "pursuits"})`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
            <g className="rotate-90" style={{ transformOrigin: "70px 70px" }}>
              <text x="70" y="68" textAnchor="middle" className="fill-text font-display text-[18px] font-semibold">
                {formatDollars(total)}
              </text>
              <text x="70" y="86" textAnchor="middle" className="fill-muted font-mono text-[10px] uppercase tracking-widest">
                live value
              </text>
            </g>
          </svg>
          <ul className="flex w-full flex-col gap-1.5">
            {slices.map((s) => (
              <li key={s.key}>
                <Link href={pipelineHrefForStage(s.key)} className="flex items-center justify-between gap-3 font-body text-[13px] text-text hover:text-accent">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorOf(s.key) }} aria-hidden />
                    {labelOf(s.key)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted">
                    {formatDollars(s.value)} · {Math.round((s.value / total) * 100)}%
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/** Opportunities added each month over the last year: one column a month, the busiest and the current month labelled, the rest on hover. */
export function MonthlyTrendPanel({ months }: { months: MonthBar[] }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  const total = months.reduce((n, m) => n + m.count, 0);
  const peak = months.reduce((a, m, i) => (m.count > months[a]!.count ? i : a), 0);
  const last = months.length - 1;
  return (
    <Panel title="New opportunities by month" eyebrow={`${total} in the last 12 months`}>
      <div className="flex h-44 items-end gap-1.5 border-b border-layer/15 pb-0 sm:gap-2" role="img" aria-label={months.map((m) => `${m.label} ${m.count}`).join(", ")}>
        {months.map((m, i) => (
          <div key={m.key} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            {(i === peak || i === last) && m.count > 0 ? <span className="mb-1 font-mono text-[11px] font-semibold tabular-nums text-text">{m.count}</span> : null}
            <span
              className="block w-full max-w-[24px] rounded-t-[4px] transition-[filter] group-hover:brightness-110"
              style={{ height: m.count ? `${Math.max(4, (m.count / max) * 82)}%` : "0", background: i === last ? THEME.cobalt : withAlpha(THEME.cobalt, 0.45) }}
            />
            <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border border-layer/15 bg-paper px-2 py-1 font-mono text-[10px] text-text shadow-lg group-hover:block">
              {m.label} {m.key.slice(0, 4)}: {m.count} added{m.value ? ` · ${formatDollars(m.value)}` : ""}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 sm:gap-2">
        {months.map((m) => (
          <span key={m.key} className="flex-1 text-center font-mono text-[10px] uppercase text-subtle">
            {m.label}
          </span>
        ))}
      </div>
    </Panel>
  );
}
