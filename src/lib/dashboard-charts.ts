import type { OpportunityStage } from "@/db/schema";
import { EXPIRED_KEY, isExpired } from "@/lib/opportunity-expired";
import { MARKETS, buyerName, marketOf, type Market } from "@/lib/opportunity-market";
import { fullValueOf } from "@/lib/pipeline-drill";

/**
 * BL-DASHBOARD-VISUAL (owner, 2026-12-05: "make it really visually
 * pleasing and something that attracts the eye and conveys the message")
 * — the numbers behind the Dashboard's pictures, from the rows the
 * organization snapshot already holds. Pure: no database, no clock of
 * its own (callers pass `now`).
 */

type Row = {
  id: string;
  title: string;
  agency: string;
  stage: OpportunityStage;
  valueLow: string;
  valueHigh: string;
  responseDueDate: Date | null;
};

const CLOSED: ReadonlySet<OpportunityStage> = new Set(["won", "lost", "no_bid"]);
const DAY = 86_400_000;

/** Whole UTC days from `now` to `d` (negative when past). */
export function daysFrom(now: Date, d: Date): number {
  const a = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((b - a) / DAY);
}

export type DashboardHeadline = { active: number; pipelineValue: number; dueIn30: number; overdue: number };

/**
 * Live pursuits: not won, lost, no-bid or expired. Their full value, how
 * many are due within 30 days, how many are overdue. BL-PIPELINE-EXPIRED
 * (2026-12-09): every stage before Submitted now expires the day after
 * its date, so Overdue counts the expired ones (the Expired bar's count);
 * a Submitted pursuit is past its date by design and is never overdue.
 */
export function dashboardHeadline(rows: readonly Row[], now: Date): DashboardHeadline {
  let active = 0;
  let pipelineValue = 0;
  let dueIn30 = 0;
  let overdue = 0;
  for (const r of rows) {
    if (CLOSED.has(r.stage)) continue;
    if (isExpired(r, now)) {
      overdue += 1;
      continue;
    }
    active += 1;
    pipelineValue += fullValueOf(r);
    if (!r.responseDueDate) continue;
    const d = daysFrom(now, r.responseDueDate);
    if (d >= 0 && d <= 30) dueIn30 += 1;
  }
  return { active, pipelineValue, dueIn30, overdue };
}

export type DeadlineDot = { id: string; title: string; agency: string; stage: OpportunityStage; days: number; date: string };

/**
 * The live pursuits with a response date from `pastDays` ago up to
 * `aheadDays` ahead, nearest first. Expired ones (any stage before Submitted
 * past their date) are left out: they are counted on the Expired bar.
 */
export function deadlineDots(rows: readonly Row[], now: Date, aheadDays = 90, pastDays = 14): DeadlineDot[] {
  const out: DeadlineDot[] = [];
  for (const r of rows) {
    if (!r.responseDueDate || CLOSED.has(r.stage) || isExpired(r, now)) continue;
    const days = daysFrom(now, r.responseDueDate);
    if (days < -pastDays || days > aheadDays) continue;
    // Writing is shown as Developed, like the stage chart.
    out.push({ id: r.id, title: r.title, agency: r.agency, stage: r.stage === "writing" ? "pre_proposal" : r.stage, days, date: r.responseDueDate.toISOString().slice(0, 10) });
  }
  return out.sort((a, b) => a.days - b.days);
}

export type Outcomes = { won: number; lost: number; noBid: number; wonValue: number; lostValue: number; winRate: number | null };

/** Won, lost and no-bid, with the value of each side; the win rate is won over won-plus-lost (no-bids are not losses). */
export function outcomes(rows: readonly Row[]): Outcomes {
  const o = { won: 0, lost: 0, noBid: 0, wonValue: 0, lostValue: 0 };
  for (const r of rows) {
    if (r.stage === "won") {
      o.won += 1;
      o.wonValue += fullValueOf(r);
    } else if (r.stage === "lost") {
      o.lost += 1;
      o.lostValue += fullValueOf(r);
    } else if (r.stage === "no_bid") o.noBid += 1;
  }
  const decided = o.won + o.lost;
  return { ...o, winRate: decided ? Math.round((o.won / decided) * 100) : null };
}

/** The stage keys the Dashboard's stage chart shows, in pipeline order, with Expired after the live stages. */
export const STAGE_CHART_KEYS = ["identified", "sources_sought", "qualification", "capture", "pre_proposal", "submitted", EXPIRED_KEY] as const;

type DatedRow = Row & { createdAt: Date };

export type MonthBar = { key: string; label: string; count: number; value: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Opportunities added each month for the last `months` months (this month last), by creation date in UTC, with their full value. */
export function monthlyAdded(rows: readonly DatedRow[], now: Date, months = 12): MonthBar[] {
  const out: MonthBar[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: MONTHS[d.getUTCMonth()]!, count: 0, value: 0 });
  }
  const at = new Map(out.map((m, i) => [m.key, i]));
  for (const r of rows) {
    const k = `${r.createdAt.getUTCFullYear()}-${String(r.createdAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const i = at.get(k);
    if (i === undefined) continue;
    out[i]!.count += 1;
    out[i]!.value += fullValueOf(r);
  }
  return out;
}

export type ValueSlice = { key: OpportunityStage; value: number; count: number };

/** The live pipeline's full value split by stage (Developed includes writing), largest share first; stages with no value are left out. */
export function valueByStage(rows: readonly Row[], now: Date): ValueSlice[] {
  const m = new Map<OpportunityStage, ValueSlice>();
  for (const r of rows) {
    if (CLOSED.has(r.stage) || isExpired(r, now)) continue;
    const key: OpportunityStage = r.stage === "writing" ? "pre_proposal" : r.stage;
    const s = m.get(key) ?? { key, value: 0, count: 0 };
    s.value += fullValueOf(r);
    s.count += 1;
    m.set(key, s);
  }
  return Array.from(m.values()).filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
}

export type WinTally = { bids: number; won: number; lost: number; pursuing: number; wonValue: number; winRate: number | null };
export type BuyerTally = WinTally & { name: string; state: string };
export type MarketTally = WinTally & { market: Market; buyers: BuyerTally[]; states: Record<string, WinTally> };

type MarketedRow = Row & { source?: string | null; placeOfPerformance?: string | null; market?: string | null; marketState?: string | null };

const emptyTally = (): WinTally => ({ bids: 0, won: 0, lost: 0, pursuing: 0, wonValue: 0, winRate: null });

function count(t: WinTally, r: MarketedRow, live: boolean) {
  if (r.stage === "submitted" || r.stage === "won" || r.stage === "lost") t.bids += 1;
  if (r.stage === "won") {
    t.won += 1;
    t.wonValue += fullValueOf(r);
  } else if (r.stage === "lost") t.lost += 1;
  else if (live && r.stage !== "submitted") t.pursuing += 1;
}

const rate = (t: WinTally) => {
  t.winRate = t.won + t.lost ? Math.round((t.won / (t.won + t.lost)) * 100) : null;
};

/**
 * BL-WIN-MAP — where the company bids and wins, by market (the stored
 * market or ForgeAXI's guess), then by buyer within it, and by state for
 * every market but federal. Bids are submitted, won or lost; pursuing is
 * live work not yet submitted; the win rate is won over won plus lost.
 * Markets with nothing in them are left out; buyers sort by bids, then wins.
 */
export function winsByMarket(rows: readonly MarketedRow[], now: Date): MarketTally[] {
  const markets = new Map<Market, MarketTally>();
  for (const r of rows) {
    if (r.stage === "no_bid") continue;
    const live = !CLOSED.has(r.stage) && !isExpired(r, now);
    if (!live && r.stage !== "won" && r.stage !== "lost") continue;
    const { market, state } = marketOf(r);
    const m = markets.get(market) ?? { ...emptyTally(), market, buyers: [], states: {} };
    count(m, r, live);
    const name = buyerName(r.agency) || "Unnamed buyer";
    let b = m.buyers.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!b) {
      b = { ...emptyTally(), name, state };
      m.buyers.push(b);
    }
    count(b, r, live);
    if (state && market !== "federal") {
      const st = (m.states[state] ??= emptyTally());
      count(st, r, live);
    }
    markets.set(market, m);
  }
  const out = MARKETS.map((k) => markets.get(k)).filter((m): m is MarketTally => !!m);
  for (const m of out) {
    rate(m);
    m.buyers.forEach(rate);
    Object.values(m.states).forEach(rate);
    m.buyers.sort((a, b) => b.bids - a.bids || b.won - a.won || b.pursuing - a.pursuing || a.name.localeCompare(b.name));
  }
  return out;
}
