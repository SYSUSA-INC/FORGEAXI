"use client";

import { useEffect, useState } from "react";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import type { ProtestCheckRow } from "@/lib/protest-check";
import { getProtestCheckAction, startProtestCheckAction } from "./outcome-ai-actions";
import type { ProtestGround, ProtestRiskTier } from "@/db/schema";
import { withAlpha, THEME } from "@/lib/theme-colors";

const TIER_LABEL: Record<ProtestRiskTier, string> = {
  none: "None",
  weak: "Weak",
  colorable: "Colorable",
  strong: "Strong",
};

const TIER_COLOR: Record<ProtestRiskTier, string> = {
  none: THEME.muted,
  weak: THEME.brass,
  colorable: THEME.brassDeep,
  strong: THEME.red,
};

const STRENGTH_COLOR: Record<ProtestGround["strength"], string> = {
  weak: THEME.brass,
  colorable: THEME.brassDeep,
  strong: THEME.red,
};

/**
 * BL-FB-WIN-PROTEST — Protest viability check panel.
 *
 * Renders only on lost proposals. Loads cached result via useEffect,
 * lets users re-run the analysis on demand. BL-STAB-15 part 3c — the
 * run is a background job; the stored check is loaded again when it ends.
 */
export function ProtestViabilityPanel({
  proposalId,
  outcomeType,
  initialJob = null,
}: {
  proposalId: string;
  outcomeType: string | null;
  initialJob?: AiJobView | null;
}) {
  const [check, setCheck] = useState<ProtestCheckRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const job = useAiJob({ kind: "proposal_protest", resourceId: proposalId, initial: initialJob });
  const busy = job.starting || job.open;
  const settledAt = job.job && !job.job.open ? job.job.finishedAt : null;
  const [expandedGround, setExpandedGround] = useState<number | null>(null);

  const eligible = outcomeType === "lost";

  useEffect(() => {
    if (!eligible) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await getProtestCheckAction(proposalId);
      if (cancelled) return;
      if (res.ok) setCheck(res.check);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [proposalId, eligible, settledAt]);

  function runCheck() {
    void job.start(() => startProtestCheckAction(proposalId));
  }

  if (!eligible) return null;

  const tier = check?.riskTier ?? "none";
  const tierColor = TIER_COLOR[tier];

  return (
    <Panel
      title="Protest viability"
      eyebrow={
        check
          ? `Analysis run ${new Date(check.createdAt).toLocaleString()}${check.stubbed ? " · stub" : ""}`
          : "GAO / COFC bid-protest viability check"
      }
      actions={
        <button
          type="button"
          onClick={runCheck}
          disabled={busy}
          className="aur-btn aur-btn-primary disabled:opacity-60"
          title="Analyze debrief weaknesses against GAO protest grounds and controlling cases."
        >
          {job.starting
            ? "Starting…"
            : job.open
            ? "Analyzing…"
            : check
              ? "Re-run analysis"
              : "Run protest check"}
        </button>
      }
    >
      <p className="font-body text-[12px] leading-relaxed text-muted">
        Examines debrief weaknesses and evaluation criteria to surface specific
        GAO protest grounds. Only flags actionable grounds — not every loss
        produces a viable challenge. Not legal advice; consult counsel before
        filing.
      </p>

      <AiJobStatus job={job.job} error={job.error} align="left" />

      {!loaded ? (
        <div className="mt-3 font-mono text-[11px] text-subtle">Loading…</div>
      ) : !check ? (
        <div className="mt-3 rounded-md border border-dashed border-layer/10 px-3 py-3 font-mono text-[11px] text-muted">
          No protest analysis yet. Click &quot;Run protest check&quot; above.
          For best results, record the official debrief first.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Risk tier badge + summary */}
          <div className="flex items-start gap-3">
            <span
              className="shrink-0 rounded px-2 py-1 font-mono text-[11px] uppercase tracking-widest"
              style={{
                color: tierColor,
                backgroundColor: withAlpha(tierColor, 0.1),
                border: `1px solid ${withAlpha(tierColor, 0.31)}`,
              }}
            >
              {TIER_LABEL[tier]}
            </span>
            <p className="font-body text-[13px] leading-relaxed text-text">
              {check.summary}
            </p>
          </div>

          {/* Grounds list */}
          {check.grounds.length > 0 ? (
            <div className="border-t border-layer/5 pt-4">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-label text-muted">
                Identified grounds ({check.grounds.length})
              </div>
              <ul>
                {check.grounds.map((g, i) => {
                  const gc = STRENGTH_COLOR[g.strength];
                  const expanded = expandedGround === i;
                  return (
                    <li
                      key={i}
                      className="border-t border-layer/10"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGround(expanded ? null : i)
                        }
                        className="flex w-full items-start gap-3 py-2.5 text-left"
                      >
                        <span
                          className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                          style={{
                            color: gc,
                            backgroundColor: withAlpha(gc, 0.1),
                            border: `1px solid ${withAlpha(gc, 0.31)}`,
                          }}
                        >
                          {g.strength}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-[11px] text-text">
                            {g.groundType}
                          </div>
                          <div className="mt-0.5 font-body text-[12px] leading-relaxed text-muted">
                            {g.description}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-subtle">
                          {expanded ? "▲" : "▼"}
                        </span>
                      </button>

                      {expanded && g.controllingCases.length > 0 ? (
                        <div className="border-t border-layer/5 px-3 pb-3 pt-2">
                          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-label text-subtle">
                            Controlling cases
                          </div>
                          <ul className="space-y-2">
                            {g.controllingCases.map((c, ci) => (
                              <li key={ci} className="font-mono text-[11px]">
                                <div className="text-teal-300">{c.citation}</div>
                                <div className="mt-0.5 text-muted">
                                  {c.holding}
                                </div>
                                <div className="mt-0.5 text-subtle">
                                  {c.relevance}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {/* Disclaimer */}
          {check.summary ? (
            <div className="border-t border-layer/5 pt-3">
              <p className="font-mono text-[10px] leading-relaxed text-subtle">
                {check.grounds.length > 0
                  ? "This is preliminary legal analysis only, not legal advice. Consult qualified bid-protest counsel before filing any protest. GAO protests must be filed within 10 days of the debriefing (FAR 33.103)."
                  : "Protest viability analysis complete. No actionable grounds identified from the available debrief record."}
              </p>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
