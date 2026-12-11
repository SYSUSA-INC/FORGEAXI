"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STEP_DOT as DOT, STEP_GROUP_LABELS, STEP_STATUS_LABELS, type OpportunityStep, type StepGroupKey, type StepStatus } from "@/lib/opportunity-steps";

/** Fill and dot per status: green complete, brass partly done, muted not started, red blocked or overdue (DESIGN_SYSTEM §4). */
const FILL: Record<StepStatus, string> = {
  complete: "bg-green/15 hover:bg-green/25",
  partial: "bg-brass/15 hover:bg-brass/25",
  not_started: "bg-layer/5 hover:bg-layer/10",
  blocked: "bg-red/15 hover:bg-red/25",
  reference: "bg-layer/5 hover:bg-layer/10",
};
const LEGEND: readonly StepStatus[] = ["complete", "partial", "not_started", "blocked"];

/**
 * BL-NAV-OPP-STEPS (owner, 2026-12-02) — the opportunity's pages as a row
 * of steps under the lifecycle chevron, grouped by stage and shown up to
 * the stage the opportunity has reached; each step is coloured by how far
 * along it is. It replaces the eleven tabs. A step of a later stage still
 * opens by its address (old links and emails), and then joins the row,
 * marked as a later stage. Activity is a plain link at the right.
 */
export function OpportunitySteps({ id, shown, later, decideEarly = false }: { id: string; shown: OpportunityStep[]; later: OpportunityStep[]; decideEarly?: boolean }) {
  const pathname = usePathname() ?? "";
  const base = `/opportunities/${id}`;
  const rest = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\//, "") : "";
  const here = rest.split("/")[0] ?? "";
  // The page open now, when it belongs to a stage not reached yet.
  const ahead = later.filter((s) => s.path === here && !s.hash);
  const steps = [...shown, ...ahead];
  const groups: { key: StepGroupKey; steps: OpportunityStep[] }[] = [];
  for (const s of steps) {
    const last = groups[groups.length - 1];
    if (last && last.key === s.group) last.steps.push(s);
    else groups.push({ key: s.group, steps: [s] });
  }
  const reachedCount = new Set(shown.map((s) => s.group)).size;

  return (
    <nav aria-label="Opportunity steps" className="mb-4 border-b border-layer/10 pb-3">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        {groups.map((g, gi) => (
          <div key={g.key} className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-label text-subtle">
              {STEP_GROUP_LABELS[g.key]}
              {gi >= reachedCount ? " · later stage" : ""}
            </span>
            <ol className="flex items-stretch gap-[2px]">
              {g.steps.map((s, i) => {
                const current = !s.hash && s.path === here;
                const first = gi === 0 && i === 0;
                return (
                  <li key={s.key}>
                    <Link
                      href={`${base}${s.path ? `/${s.path}` : ""}${s.hash ? `#${s.hash}` : ""}`}
                      aria-current={current ? "page" : undefined}
                      title={`${STEP_STATUS_LABELS[s.status]}: ${s.note}`}
                      className={`flex h-7 items-center gap-1.5 whitespace-nowrap font-body text-[12px] transition-colors ${FILL[s.status]} ${current ? "font-semibold text-text shadow-[inset_0_-2px_0_0_currentColor]" : "font-medium text-text"} ${first ? "pl-3 pr-4" : "pl-4 pr-4"}`}
                      style={{ clipPath: first ? "polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%)" : "polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%, 8px 50%)" }}
                    >
                      <span aria-hidden className={`h-1.5 w-1.5 flex-none rounded-full ${DOT[s.status]}`} />
                      {s.label}
                      <span className="sr-only"> ({STEP_STATUS_LABELS[s.status]})</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-3">
        {decideEarly ? (
          <Link
            href={`${base}/evaluation#decision`}
            title="Record the decision before the Evaluate steps are done; you will be asked why"
            className="flex h-7 items-center font-body text-[12px] font-medium text-accent hover:underline"
          >
            Decide early
          </Link>
        ) : null}
        <Link href={`${base}/activity`} aria-current={here === "activity" ? "page" : undefined} className={`flex h-7 items-center font-body text-[12px] font-medium hover:text-text hover:underline ${here === "activity" ? "text-text underline" : "text-muted"}`}>
          Activity
        </Link>
        </div>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-subtle">
        {LEGEND.map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[k]}`} />
            {STEP_STATUS_LABELS[k]}
          </span>
        ))}
      </p>
    </nav>
  );
}
