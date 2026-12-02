import Link from "next/link";
import { LIFECYCLE, lifecycleIndex, type LifecycleKey } from "@/lib/lifecycle";
import { STEP_DOT, STEP_STATUS_LABELS, type StepStatus } from "@/lib/opportunity-steps";

/**
 * BL-NAV-LIFECYCLE — the process chevron: Identify → Evaluate → Decide →
 * Capture → Plan → Develop → Deliver → Measure. The current stage in blue, the
 * stages before it in a pale blue, the rest on paper; each chevron
 * links to its stage page. Server component; on every stage page and on
 * every opportunity and proposal.
 *
 * BL-NAV-OPP-STEPS (owner, 2026-12-02) — on an opportunity, `dots` puts
 * a dot before a stage's name: the sum of the steps under that stage
 * (green complete, brass partly done, grey not started, red blocked or
 * overdue). The dot sits on a paper disc so it reads on every fill.
 */
export function LifecycleChevron({ current, className = "", dots }: { current: LifecycleKey; className?: string; dots?: Partial<Record<LifecycleKey, StepStatus>> }) {
  const at = lifecycleIndex(current);
  const last = LIFECYCLE.length - 1;
  return (
    <nav aria-label="Proposal lifecycle" className={`mb-5 w-full overflow-x-auto ${className}`}>
      <ol className="flex min-w-max items-stretch gap-[2px]">
        {LIFECYCLE.map((stage, i) => {
          const here = i === at;
          const done = i < at;
          const tone = here ? "bg-action text-on-action" : done ? "bg-cobalt/20 text-text hover:bg-cobalt/30" : "bg-layer/5 text-muted hover:bg-layer/10";
          const shape =
            i === 0
              ? "polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)"
              : i === last
                ? "polygon(0 0, 100% 0, 100% 100%, 0 100%, 12px 50%)"
                : "polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)";
          return (
            <li key={stage.key}>
              <Link
                href={stage.href}
                aria-current={here ? "step" : undefined}
                title={`${here ? `${stage.label}: the current stage` : stage.label}${dots?.[stage.key] ? `. Its steps: ${STEP_STATUS_LABELS[dots[stage.key]!].toLowerCase()}` : ""}`}
                className={`flex h-9 items-center font-body text-[13px] font-medium transition-colors ${tone} ${i === 0 ? "pl-4 pr-6" : i === last ? "pl-6 pr-4" : "px-6"}`}
                style={{ clipPath: shape }}
              >
                {dots?.[stage.key] ? (
                  <span aria-hidden className="mr-2 flex h-3 w-3 flex-none items-center justify-center rounded-full bg-paper">
                    <span className={`h-2 w-2 rounded-full ${STEP_DOT[dots[stage.key]!]}`} />
                  </span>
                ) : null}
                {stage.label}
                {dots?.[stage.key] ? <span className="sr-only"> ({STEP_STATUS_LABELS[dots[stage.key]!]})</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
