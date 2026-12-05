"use client";

import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import type { MarketTally, WinTally } from "@/lib/dashboard-charts";
import { formatDollars } from "@/lib/money";
import { MARKET_LABELS, US_STATES, type Market } from "@/lib/opportunity-market";
import { THEME, withAlpha } from "@/lib/theme-colors";

/**
 * BL-WIN-MAP (owner, 2026-12-05: "show the customer the federal agencies
 * they are submitting proposals to and where we are winning … which
 * state they are submitting to and where they are winning, and similarly
 * for other verticals") — the Dashboard's "Where you win": a tab for all
 * markets and one per market; each shows bids, wins, the win rate and the
 * value won, the buyers ranked, and for every market but federal a map
 * of the states shaded by win rate. One hue, light to dark (win rate is
 * a magnitude); a state with bids but nothing decided is outlined.
 */

// A tile map: each state one square, laid out roughly where it sits.
const TILES: Record<string, [number, number]> = {
  AK: [0, 0], ME: [11, 0], VT: [10, 1], NH: [11, 1],
  WA: [1, 2], ID: [2, 2], MT: [3, 2], ND: [4, 2], MN: [5, 2], IL: [6, 2], WI: [7, 2], MI: [8, 2], NY: [9, 2], RI: [10, 2], MA: [11, 2],
  OR: [1, 3], NV: [2, 3], WY: [3, 3], SD: [4, 3], IA: [5, 3], IN: [6, 3], OH: [7, 3], PA: [8, 3], NJ: [9, 3], CT: [10, 3],
  CA: [1, 4], UT: [2, 4], CO: [3, 4], NE: [4, 4], MO: [5, 4], KY: [6, 4], WV: [7, 4], VA: [8, 4], MD: [9, 4], DE: [10, 4],
  AZ: [2, 5], NM: [3, 5], KS: [4, 5], AR: [5, 5], TN: [6, 5], NC: [7, 5], SC: [8, 5], DC: [9, 5],
  OK: [4, 6], LA: [5, 6], MS: [6, 6], AL: [7, 6], GA: [8, 6],
  HI: [0, 7], TX: [4, 7], FL: [9, 7], PR: [11, 7],
};

const pct = (t: WinTally) => (t.winRate === null ? "—" : `${t.winRate}%`);

function Figures({ t }: { t: WinTally }) {
  const items = [
    { label: "Bids", value: String(t.bids) },
    { label: "Won", value: String(t.won) },
    { label: "Win rate", value: pct(t) },
    { label: "Value won", value: t.wonValue ? formatDollars(t.wonValue) : "—" },
    { label: "Pursuing", value: String(t.pursuing) },
  ];
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
      {items.map((i) => (
        <div key={i.label}>
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">{i.label}</div>
          <div className="font-display text-2xl font-semibold tabular-nums text-text">{i.value}</div>
        </div>
      ))}
    </div>
  );
}

function RateBar({ t }: { t: WinTally }) {
  return (
    <span className="flex items-center gap-2">
      <span className="relative block h-2 w-20 overflow-hidden rounded-[4px]" style={{ background: withAlpha(THEME.layer, 0.08) }}>
        {t.winRate !== null ? <span className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${t.winRate}%`, background: THEME.green }} /> : null}
      </span>
      <span className="w-9 text-right tabular-nums">{pct(t)}</span>
    </span>
  );
}

const SHOWN = 8;

function Table({ head, rows }: { head: string; rows: (WinTally & { name: string })[] }) {
  const [all, setAll] = useState(false);
  const list = all ? rows : rows.slice(0, SHOWN);
  return (
    <div className="min-w-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] font-mono text-[12px]">
          <thead>
            <tr className="border-b border-layer/15 text-left text-[10px] uppercase tracking-label text-muted">
              <th className="py-2 pr-3 font-normal">{head}</th>
              <th className="py-2 pr-3 text-right font-normal">Bids</th>
              <th className="py-2 pr-3 text-right font-normal">Won</th>
              <th className="py-2 pr-3 text-right font-normal">Lost</th>
              <th className="py-2 pr-3 font-normal">Win rate</th>
              <th className="py-2 pr-3 text-right font-normal">Value won</th>
              <th className="py-2 text-right font-normal">Pursuing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-layer/10">
            {list.map((r) => (
              <tr key={r.name}>
                <td className="max-w-[14rem] truncate py-2 pr-3 font-body text-[13px] text-text" title={r.name}>
                  {r.name}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-text">{r.bids}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-text">{r.won}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-muted">{r.lost}</td>
                <td className="py-2 pr-3 text-muted">
                  <RateBar t={r} />
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-text">{r.wonValue ? formatDollars(r.wonValue) : "—"}</td>
                <td className="py-2 text-right tabular-nums text-muted">{r.pursuing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN ? (
        <button type="button" className="aur-link mt-2 font-mono text-[11px]" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </div>
  );
}

function StateMap({ states }: { states: Record<string, WinTally> }) {
  const [hover, setHover] = useState<string | null>(null);
  const shown = hover ? states[hover] : null;
  return (
    <div>
      <div className="relative grid gap-[3px]" style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gridTemplateRows: "repeat(8, minmax(0, 1fr))" }}>
        {Object.entries(TILES).map(([code, [x, y]]) => {
          const t = states[code];
          const decided = t && t.winRate !== null;
          const alpha = decided ? 0.18 + (t!.winRate! / 100) * 0.82 : 0;
          const dark = decided && alpha > 0.55;
          return (
            <button
              key={code}
              type="button"
              onMouseEnter={() => setHover(code)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(code)}
              onBlur={() => setHover(null)}
              className={`flex aspect-square items-center justify-center rounded-[4px] font-mono text-[10px] ${dark ? "text-paper" : t ? "text-text" : "text-subtle"}`}
              style={{
                gridColumn: x + 1,
                gridRow: y + 1,
                background: decided ? withAlpha(THEME.cobalt, alpha) : withAlpha(THEME.layer, 0.05),
                boxShadow: t && !decided ? `inset 0 0 0 1.5px ${THEME.cobalt}` : undefined,
              }}
              aria-label={`${US_STATES[code]}: ${t ? `${t.bids} bids, ${t.won} won, win rate ${pct(t)}` : "no bids"}`}
            >
              {code}
            </button>
          );
        })}
      </div>
      <div className="mt-2 min-h-[2.5rem] font-mono text-[11px] text-muted">
        {hover ? (
          <>
            <span className="text-text">{US_STATES[hover]}</span>
            {shown ? ` · ${shown.bids} ${shown.bids === 1 ? "bid" : "bids"} · ${shown.won} won · ${shown.lost} lost · win rate ${pct(shown)}${shown.wonValue ? ` · ${formatDollars(shown.wonValue)} won` : ""}${shown.pursuing ? ` · ${shown.pursuing} pursuing` : ""}` : " · no bids yet"}
          </>
        ) : (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5">
              Win rate 0%
              <span className="h-2 w-16 rounded-[4px]" style={{ background: `linear-gradient(to right, ${withAlpha(THEME.cobalt, 0.18)}, ${THEME.cobalt})` }} aria-hidden />
              100%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ boxShadow: `inset 0 0 0 1.5px ${THEME.cobalt}` }} aria-hidden />
              bids, nothing decided yet
            </span>
            <span>Point at a state for its numbers</span>
          </span>
        )}
      </div>
    </div>
  );
}

export function WhereYouWinPanel({ markets }: { markets: MarketTally[] }) {
  const [tab, setTab] = useState<Market | "all">("all");
  const total: WinTally = markets.reduce(
    (t, m) => ({ bids: t.bids + m.bids, won: t.won + m.won, lost: t.lost + m.lost, pursuing: t.pursuing + m.pursuing, wonValue: t.wonValue + m.wonValue, winRate: null }),
    { bids: 0, won: 0, lost: 0, pursuing: 0, wonValue: 0, winRate: null } as WinTally,
  );
  total.winRate = total.won + total.lost ? Math.round((total.won / (total.won + total.lost)) * 100) : null;
  const current = tab === "all" ? null : markets.find((m) => m.market === tab) ?? null;
  const maxWon = Math.max(1, ...markets.map((m) => m.wonValue));

  return (
    <section className="mb-6">
      <Panel title="Where you win" eyebrow="By market, buyer and state">
        {markets.length === 0 ? (
          <p className="font-body text-[13px] text-muted">Once you bid, this shows which agencies, states and buyers you win with.</p>
        ) : (
          <div className="flex flex-col gap-5">
            <div role="tablist" aria-label="Markets" className="flex flex-wrap gap-1 border-b border-layer/10">
              {[{ key: "all" as const, label: "All markets", bids: total.bids }, ...markets.map((m) => ({ key: m.market, label: MARKET_LABELS[m.market], bids: m.bids }))].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={`-mb-px border-b-2 px-3 py-2 font-body text-[13px] transition-colors ${tab === t.key ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}
                >
                  {t.label} <span className="font-mono text-[11px] tabular-nums text-subtle">{t.bids}</span>
                </button>
              ))}
            </div>

            <Figures t={current ?? total} />

            {current === null ? (
              <ul className="flex flex-col gap-2">
                {markets.map((m) => (
                  <li key={m.market}>
                    <button type="button" onClick={() => setTab(m.market)} className="grid w-full grid-cols-[8rem_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-layer/[0.04] sm:grid-cols-[10rem_1fr_14rem]">
                      <span className="truncate font-body text-[13px] text-text">{MARKET_LABELS[m.market]}</span>
                      <span className="flex items-center gap-2">
                        <span className="block h-4 rounded-r-[4px]" style={{ width: m.wonValue ? `${Math.max(3, (m.wonValue / maxWon) * 100)}%` : "0", background: THEME.green }} />
                        <span className="font-mono text-[12px] font-semibold tabular-nums text-text">{m.wonValue ? formatDollars(m.wonValue) : "—"}</span>
                      </span>
                      <span className="text-right font-mono text-[11px] tabular-nums text-muted">
                        {m.bids} {m.bids === 1 ? "bid" : "bids"} · {m.won} won · {pct(m)}
                      </span>
                    </button>
                  </li>
                ))}
                <li className="px-2 font-mono text-[10px] uppercase tracking-label text-subtle">Bars: value won. Click a market for its buyers and states.</li>
              </ul>
            ) : current.market === "federal" || Object.keys(current.states).length === 0 ? (
              <Table head={current.market === "federal" ? "Agency" : "Buyer"} rows={current.buyers} />
            ) : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <StateMap states={current.states} />
                <Table head="Buyer" rows={current.buyers} />
              </div>
            )}
            <p className="font-mono text-[10px] text-subtle">
              Bids are proposals submitted, won or lost; the win rate is won out of won plus lost. A market or state ForgeAXI guessed can be corrected on the opportunity.
            </p>
          </div>
        )}
      </Panel>
    </section>
  );
}
