"use client";

import { useState, type ReactNode } from "react";

/**
 * BL-SCOUT-ONEPAGE — one row of the Scout's results, the same for every
 * source (the nightly finds, a SAM.gov search, a pasted eBuy RFQ): the
 * AI's call, the title and agency, the source, the due date, the fit and
 * the actions (Add to pipeline first) on one line; the reasons, the AI's
 * rationale and the description open below it.
 */
export type ResultCall = { label: string; tone: "pursue" | "watch" | "skip" | "none"; title?: string };

/**
 * BL-STAB-19 — the columns, the same fixed widths in the heading and in
 * every row so each heading sits over its column (each row is its own
 * grid: with "auto" columns the headings drifted; owner, 2026-12-02).
 * AI call · Opportunity · Source · Issued · Due · Fit score · actions.
 */
const COLS = "xl:grid-cols-[5.5rem_minmax(12rem,1fr)_5rem_5.5rem_4rem_4.5rem_15.5rem]";
const COLS_SELECT = "xl:grid-cols-[7rem_minmax(12rem,1fr)_5rem_5.5rem_4rem_4.5rem_15.5rem]";

/** A date as the page prints it, MM/DD/YYYY, from an ISO date or timestamp; null when there is none. */
export function issuedLabel(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[2]}/${m[3]}/${m[1]}` : null;
}

const TONE: Record<ResultCall["tone"], string> = {
  pursue: "border-emerald/40 bg-emerald/10 text-emerald-300",
  watch: "border-cobalt/40 bg-cobalt/10 text-text",
  skip: "border-rose/40 bg-rose/10 text-rose-300",
  none: "border-layer/15 bg-layer/[0.04] text-muted",
};

export function ResultRow({
  call,
  title,
  href,
  meta,
  source,
  issued,
  due,
  dueSoon,
  fit,
  badges,
  details,
  actions,
  below,
  select,
  muted,
  defaultOpen = false,
}: {
  call: ResultCall;
  title: string;
  /** The notice on its source (SAM.gov), opened in a new tab. */
  href?: string | null;
  /** Agency · notice type · NAICS, in one line. */
  meta: string;
  source: string;
  /** The date the notice was issued (posted), as printed; null when the source gives none. */
  issued?: string | null;
  /** "25d", "due 2d ago", "ends in 90d", or null. */
  due: string | null;
  dueSoon?: boolean;
  fit?: number | null;
  /** Short tags beside the title (In the pipeline, Recompete). */
  badges?: ReactNode;
  /** What opens below the row: reasons, rationale, description. */
  details?: ReactNode;
  actions: ReactNode;
  /** Shown under the row whether or not the details are open (the reason asked on "Not for us"). */
  below?: ReactNode;
  /** A checkbox for picking several (SAM.gov search). */
  select?: { checked: boolean; disabled?: boolean; onToggle: () => void };
  muted?: boolean;
  /** Open on arrival (a pasted RFQ, whose fields are reviewed before it is added). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <li className={`border-b border-layer/10 py-2.5 last:border-b-0 ${muted ? "opacity-60" : ""}`}>
      <div className={`grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-2 xl:items-center ${select ? COLS_SELECT : COLS}`}>
        <div className="flex items-center gap-2">
          {select ? (
            <input type="checkbox" aria-label={`Pick ${title}`} checked={select.checked} disabled={select.disabled} onChange={select.onToggle} />
          ) : null}
          <span className={`inline-block w-[5.5rem] rounded border px-1.5 py-0.5 text-center font-mono text-[10px] uppercase tracking-widest ${TONE[call.tone]}`} title={call.title}>
            {call.label}
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {details ? (
              <button
                type="button"
                className="min-w-0 truncate text-left font-display text-[14px] text-text hover:underline"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                title={open ? "Hide the details" : "Show the reasons, the AI's rationale and the description"}
              >
                <span aria-hidden className="mr-1 inline-block w-3 font-mono text-[11px] text-muted">{open ? "−" : "+"}</span>
                {title}
              </button>
            ) : (
              <span className="min-w-0 truncate font-display text-[14px] text-text">{title}</span>
            )}
            {badges}
          </div>
          <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-label text-muted">
            {meta || "—"}
          </div>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] xl:contents">
          <span className="flex min-w-0 flex-row items-baseline gap-x-2 text-muted xl:flex-col">
            <span className="xl:truncate">{source}</span>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer" className="text-cobalt hover:underline" title="Open the notice on its source, in a new tab">
                notice ↗
              </a>
            ) : null}
          </span>
          <span className="text-muted" title="The date the notice was issued">
            <span className="xl:hidden">issued </span>
            {issued ?? "—"}
          </span>
          <span className={dueSoon ? "text-red" : "text-muted"}>
            <span className="xl:hidden">due </span>
            {due ?? "—"}
          </span>
          <span className="text-text" title="ForgeAXI's fit score, from the reasons shown">
            <span className="text-muted xl:hidden">fit score </span>
            {fit === null || fit === undefined ? "—" : fit}
          </span>
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">{actions}</div>
        </div>
      </div>
      {below ? <div className="mt-2 pl-0 xl:pl-[6.5rem]">{below}</div> : null}
      {open && details ? <div className="mt-2 pl-0 xl:pl-[6.5rem]">{details}</div> : null}
    </li>
  );
}

/** The column heads above a list of rows (wide screens only: narrower ones stack each row and label its figures). */
export function ResultHead({ select = false, actionsLabel = "Add or set aside" }: { select?: boolean; actionsLabel?: string }) {
  return (
    <div className={`hidden gap-x-3 border-b border-layer/10 pb-1.5 font-mono text-[10px] uppercase tracking-label text-muted xl:grid ${select ? COLS_SELECT : COLS}`}>
      <span className={select ? "pl-6" : ""}>AI call</span>
      <span>Opportunity</span>
      <span>Source</span>
      <span>Issued</span>
      <span>Due</span>
      <span>Fit score</span>
      <span className="text-right">{actionsLabel}</span>
    </div>
  );
}
