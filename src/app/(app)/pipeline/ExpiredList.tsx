import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
import { STAGE_LABELS } from "@/lib/opportunity-types";
import { SourceLink } from "@/components/opportunities/SourceLink";
import type { StageListRow } from "./StageList";
import { EXPIRED_SHOWN_DAYS } from "@/lib/opportunity-expired";

/**
 * BL-EVAL-EXPIRED (owner, 2026-12-02) — the opportunities of a stage
 * page whose response date has passed (`isExpired`), listed apart from
 * the stage's work. Nothing is deleted: a row opens its opportunity,
 * and one whose date is moved (an amendment, or an edit) is back in the
 * stage's list on the next load. Renders nothing when there are none.
 *
 * BL-PIPELINE-EXPIRED (owner, 2026-12-09) — only the ones expired within
 * the last 7 days (`EXPIRED_SHOWN_DAYS`), the most recently passed first;
 * the caller leaves the older ones out (they stay in Opportunities).
 */
export function ExpiredList({ rows }: { rows: StageListRow[] }) {
  if (rows.length === 0) return null;
  return (
    <Panel title="Expired" eyebrow={`${rows.length} ${rows.length === 1 ? "opportunity" : "opportunities"}`}>
      <p className="mb-2 font-body text-[13px] leading-[1.5] text-muted">
        The response date has passed, so these have left the list above. Each stays here for {EXPIRED_SHOWN_DAYS} days after its date and then leaves this page; it stays in Opportunities, and nothing is deleted. If the customer moved the date, correct it on the opportunity and it returns to the list above by itself.
      </p>
      <ul className="flex flex-col divide-y divide-layer/10">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
            <div className="min-w-0 flex-1">
              <Link href={`/opportunities/${r.id}`} className="block truncate font-body text-[14px] text-text hover:underline">
                {r.title}
              </Link>
              <p className="flex min-w-0 items-baseline gap-1 font-mono text-[11px] text-muted">
                <span className="truncate">{[r.agency, r.solicitationNumber, r.owner ?? "unassigned"].filter(Boolean).join(" · ")}</span>
                {r.sourceUrl ? <span aria-hidden="true">·</span> : null}
                <SourceLink source={r.source} url={r.sourceUrl} className="shrink-0" />
              </p>
            </div>
            <span className="font-mono text-[11px] text-muted">{STAGE_LABELS[r.stage]}</span>
            <span className="font-mono text-[11px] text-red">Expired{r.responseDueDate ? ` · was due ${r.responseDueDate.slice(0, 10)}` : ""}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
