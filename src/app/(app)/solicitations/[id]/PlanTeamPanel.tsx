import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
import { PLAN_COLOR_TEAM_LABELS, PLAN_ROLE_LABELS, PLAN_ROLES, type PlanColorTeam } from "@/lib/plan-logic";
import type { RosterRow } from "@/lib/team-roster";

/**
 * BL-STAB-14b item 8 — a document that belongs to an opportunity shows the
 * opportunity's one team roster read-only; it is edited on the Plan tab.
 */
export function PlanTeamPanel({ opportunityId, rows }: { opportunityId: string; rows: RosterRow[] }) {
  const people = new Set(rows.map((r) => r.userId)).size;
  return (
    <Panel
      title="Team"
      eyebrow={`${people} ${people === 1 ? "person" : "people"}`}
      actions={
        <Link href={`/opportunities/${opportunityId}/plan`} className="aur-btn aur-btn-ghost">
          Edit on the Plan tab
        </Link>
      }
    >
      <p className="mb-2 font-body text-[12px] leading-[1.5] text-muted">The opportunity&apos;s team, kept on its Plan tab. They get this document&apos;s key-date reminders and Q&amp;A alerts.</p>
      {rows.length === 0 ? (
        <p className="font-body text-[12px] text-muted">Nobody is on the team yet.</p>
      ) : (
        <ul className="flex flex-col">
          {PLAN_ROLES.flatMap((role) => rows.filter((r) => r.role === role)).map((r) => (
            <li key={`${r.userId}-${r.role}-${r.colorTeam ?? ""}`} className="border-t border-layer/10 py-1.5">
              <div className="font-mono text-[10px] uppercase tracking-label text-subtle">
                {r.colorTeam && r.colorTeam in PLAN_COLOR_TEAM_LABELS ? `${PLAN_COLOR_TEAM_LABELS[r.colorTeam as PlanColorTeam]} reviewer` : PLAN_ROLE_LABELS[r.role]}
              </div>
              <div className="truncate font-display text-[12px] font-semibold text-text">{r.userName || r.userEmail}</div>
              {r.notes ? <div className="font-body text-[11px] leading-snug text-muted">{r.notes}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
