"use client";

import Link from "next/link";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { startProposalMineAction } from "./harvest-actions";
import type { BrainMineStatus } from "./brain-actions";
import { THEME, withAlpha } from "@/lib/theme-colors";

const OUTCOME_TONE: Record<
  string,
  { label: string; color: string; bg: string; border: string }
> = {
  won: {
    label: "WON",
    color: THEME.green,
    bg: withAlpha(THEME.green, 0.08),
    border: withAlpha(THEME.green, 0.30),
  },
  lost: {
    label: "LOST",
    color: THEME.red,
    bg: withAlpha(THEME.red, 0.08),
    border: withAlpha(THEME.red, 0.30),
  },
  no_bid: {
    label: "NO BID",
    color: THEME.muted,
    bg: withAlpha(THEME.muted, 0.06),
    border: withAlpha(THEME.muted, 0.30),
  },
  withdrawn: {
    label: "WITHDRAWN",
    color: THEME.brass,
    bg: withAlpha(THEME.brass, 0.08),
    border: withAlpha(THEME.brass, 0.30),
  },
  none: {
    label: "UNTAGGED",
    color: THEME.muted,
    bg: withAlpha(THEME.muted, 0.06),
    border: withAlpha(THEME.muted, 0.30),
  },
};

export function BrainMinePanel({
  proposalId,
  initial,
  initialJob = null,
}: {
  proposalId: string;
  initial: BrainMineStatus;
  initialJob?: AiJobView | null;
}) {
  // BL-STAB-15 part 3a — the mining runs in the background; the page
  // refreshes when it is done and brings the new status.
  const status = initial;
  const job = useAiJob({ kind: "proposal_mine", resourceId: proposalId, initial: initialJob });
  const busy = job.starting || job.open;

  function mineNow() {
    void job.start(() => startProposalMineAction(proposalId));
  }

  const outcomeIsWin = status.outcomeType === "won";
  const outcomeTone =
    OUTCOME_TONE[status.outcomeLabel] ?? OUTCOME_TONE.none!;

  return (
    <Panel
      title="Brain mining"
      eyebrow={
        status.mined
          ? "Indexed for future retrieval"
          : outcomeIsWin
            ? "Promote this win into the Brain"
            : "Submit or mark won to feed the Brain"
      }
      actions={
        <button
          type="button"
          onClick={mineNow}
          disabled={busy}
          className="aur-btn aur-btn-primary disabled:opacity-60"
          title={
            status.mined
              ? "Re-run the harvest to pick up new content edits."
              : "Index this proposal's content into the Brain so future drafts can retrieve from it."
          }
        >
          {job.starting
            ? "Starting…"
            : job.open
            ? "Mining…"
            : status.mined
              ? "Re-mine"
              : "Mine into Brain"}
        </button>
      }
    >
      <p className="font-body text-[12px] leading-relaxed text-muted">
        ForgeAXI&apos;s Brain learns from your past proposals. Mining indexes
        this proposal&apos;s sections so future section drafts and Brain
        Suggest can retrieve from actual content you&apos;ve already
        delivered — not generic prose. Outcome-tagged content (won /
        lost) further steers drafts toward proven-winning patterns.
      </p>

      <div className="mt-3">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Mined" value={status.mined ? "Yes" : "No"} />
        <Stat
          label="Outcome label"
          value={outcomeTone.label}
          color={outcomeTone.color}
        />
        <Stat label="Candidates" value={String(status.candidateCount)} />
        <Stat label="Promoted" value={String(status.promotedCount)} />
      </dl>

      {status.harvestedAt ? (
        <div className="mt-3 font-mono text-[10px] text-subtle">
          Last harvested {new Date(status.harvestedAt).toLocaleString()}
        </div>
      ) : null}

      {status.artifactId ? (
        <div className="mt-3">
          <Link
            href={`/knowledge-base/import/${status.artifactId}`}
            className="font-mono text-[10px] uppercase tracking-widest text-teal underline hover:text-text"
          >
            View artifact + candidates →
          </Link>
        </div>
      ) : null}
    </Panel>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="rounded-md border border-layer/10 bg-layer/[0.02] px-3 py-2">
      <div className="font-mono text-[10px] uppercase tracking-widest text-subtle">
        {label}
      </div>
      <div
        className="mt-1 font-mono text-[12px] tabular-nums"
        style={color ? { color } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
