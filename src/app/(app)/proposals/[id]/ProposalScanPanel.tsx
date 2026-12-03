"use client";

import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import type { ProposalScanResult, StoredProposalScan } from "@/lib/proposal-scan-run";
import { startProposalScanAction } from "./proposal-scan-actions";
import { THEME, withAlpha } from "@/lib/theme-colors";

type ScanData = Extract<ProposalScanResult, { ok: true }>;

const SCORE_STYLES: Record<
  ScanData["overallScore"],
  { label: string; color: string; bg: string; border: string }
> = {
  strong: {
    label: "Strong",
    color: THEME.green,
    bg: withAlpha(THEME.green, 0.08),
    border: withAlpha(THEME.green, 0.30),
  },
  needs_work: {
    label: "Needs work",
    color: THEME.brass,
    bg: withAlpha(THEME.brass, 0.08),
    border: withAlpha(THEME.brass, 0.30),
  },
  critical: {
    label: "Critical gaps",
    color: THEME.red,
    bg: withAlpha(THEME.red, 0.08),
    border: withAlpha(THEME.red, 0.30),
  },
};

const SEVERITY_COLOR: Record<string, string> = {
  high: THEME.red,
  medium: THEME.brass,
  low: THEME.muted,
};

function toScan(initial: StoredProposalScan | null): ScanData | null {
  if (!initial) return null;
  return {
    ok: true,
    overallScore: initial.overallScore,
    summary: initial.summary,
    sectionIssues: initial.sectionIssues,
    topRecommendations: initial.topRecommendations,
    sectionThemeCoverage: initial.sectionThemeCoverage,
    contradictions: initial.contradictions,
    stubbed: initial.stubbed,
    generatedAt: initial.generatedAt,
  };
}

export function ProposalScanPanel({
  proposalId,
  initial,
  backgroundScanRunning,
  initialJob = null,
}: {
  proposalId: string;
  initial: StoredProposalScan | null;
  backgroundScanRunning: boolean;
  initialJob?: AiJobView | null;
}) {
  // The persisted scan, so the panel renders content immediately on page
  // load. BL-STAB-15 part 3a — "Scan now" runs in the background; the page
  // refreshes when it is done and brings the new stored scan.
  const scan = toScan(initial);
  const job = useAiJob({ kind: "proposal_scan", resourceId: proposalId, initial: initialJob });
  const busy = job.starting || job.open;

  function runScan() {
    void job.start(() => startProposalScanAction(proposalId));
  }

  const scoreStyle = scan ? SCORE_STYLES[scan.overallScore] : null;
  const isStale = initial?.dirtySince != null;

  return (
    <Panel
      title="AI Health Check"
      eyebrow={
        scan
          ? `Scanned ${new Date(scan.generatedAt).toLocaleString()}${scan.stubbed ? " · stub" : ""}${isStale ? " · stale" : ""}`
          : "Scan in-flight proposal for gaps"
      }
      actions={
        <button
          type="button"
          onClick={runScan}
          disabled={busy}
          className="aur-btn aur-btn-ghost disabled:opacity-60"
        >
          {job.starting ? "Starting…" : job.open ? "Scanning…" : scan ? "Re-scan" : "Scan now"}
        </button>
      }
    >
      {backgroundScanRunning ? (
        <div className="mb-2 rounded-md border border-violet-400/40 bg-violet-400/10 px-3 py-2 font-mono text-[11px] text-violet-200">
          Background scan running — reload in ~10 seconds for an updated
          report. Edits since your last scan are tracked automatically.
        </div>
      ) : isStale ? (
        <div className="mb-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-2 font-mono text-[11px] text-amber-200">
          Sections have changed since this scan. Click <strong>Re-scan</strong>{" "}
          to refresh — auto-refresh kicks in on next page load.
        </div>
      ) : null}

      {!scan && !job.error && !job.open ? (
        <p className="font-body text-[12px] leading-relaxed text-muted">
          Checks every section for empty content, thin drafts, and compliance
          gaps against the solicitation requirements. Uses one AI request.
        </p>
      ) : null}

      <AiJobStatus job={job.job} error={job.error} align="left" />

      {scan ? (
        <div className="mt-3 space-y-4">
          {/* Overall score badge */}
          {scoreStyle ? (
            <div
              className="inline-flex items-center gap-2 rounded px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
              style={{
                color: scoreStyle.color,
                background: scoreStyle.bg,
                border: `1px solid ${scoreStyle.border}`,
              }}
            >
              {scoreStyle.label}
            </div>
          ) : null}

          {/* Summary */}
          <p className="font-body text-[13px] leading-relaxed text-text">
            {scan.summary}
          </p>

          {/* Section issues */}
          {scan.sectionIssues.length > 0 ? (
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-label text-muted">
                Section issues ({scan.sectionIssues.length})
              </div>
              <ul>
                {scan.sectionIssues.map((issue) => (
                  <li
                    key={issue.sectionId}
                    className="border-t border-layer/10 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] text-text">
                        {issue.sectionTitle}
                      </span>
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                        style={{
                          color: SEVERITY_COLOR[issue.severity] ?? THEME.muted,
                          background: withAlpha(SEVERITY_COLOR[issue.severity] ?? THEME.muted, 0.1),
                          border: `1px solid ${withAlpha(SEVERITY_COLOR[issue.severity] ?? THEME.muted, 0.25)}`,
                        }}
                      >
                        {issue.severity}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-[12px] leading-relaxed text-muted">
                      {issue.issue}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="font-mono text-[11px] text-emerald">
              No section issues found.
            </div>
          )}

          {/* Theme coverage */}
          {scan.sectionThemeCoverage && scan.sectionThemeCoverage.length > 0 ? (
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-label text-muted">
                Win-theme coverage
              </div>
              <ul>
                {scan.sectionThemeCoverage.map((c) => (
                  <li
                    key={c.sectionId}
                    className="border-t border-layer/10 py-2"
                  >
                    <div className="mb-1.5 font-mono text-[11px] text-text">
                      {c.sectionTitle}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {c.reinforced.map((t) => (
                        <span
                          key={t}
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                          style={{
                            color: THEME.green,
                            backgroundColor: withAlpha(THEME.green, 0.1),
                            border: `1px solid ${withAlpha(THEME.green, 0.3)}`,
                          }}
                        >
                          ✓ {t}
                        </span>
                      ))}
                      {c.missing.map((t) => (
                        <span
                          key={t}
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                          style={{
                            color: THEME.red,
                            backgroundColor: withAlpha(THEME.red, 0.1),
                            border: `1px solid ${withAlpha(THEME.red, 0.3)}`,
                          }}
                        >
                          ✗ {t}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Contradictions */}
          {scan.contradictions && scan.contradictions.length > 0 ? (
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-label text-muted">
                Cross-volume contradictions ({scan.contradictions.length})
              </div>
              <ul>
                {scan.contradictions.map((c, i) => (
                  <li
                    key={i}
                    className="border-t border-layer/10 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-mono text-[11px] text-text">
                        {c.section1Title}{" "}
                        <span className="text-muted">vs</span>{" "}
                        {c.section2Title}
                      </div>
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest"
                        style={{
                          color: SEVERITY_COLOR[c.severity] ?? THEME.muted,
                          background: withAlpha(SEVERITY_COLOR[c.severity] ?? THEME.muted, 0.1),
                          border: `1px solid ${withAlpha(SEVERITY_COLOR[c.severity] ?? THEME.muted, 0.25)}`,
                        }}
                      >
                        {c.severity}
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-0.5 font-mono text-[10px] text-muted">
                      <div>
                        <span className="text-text">{c.section1Title}:</span>{" "}
                        {c.claim1}
                      </div>
                      <div>
                        <span className="text-text">{c.section2Title}:</span>{" "}
                        {c.claim2}
                      </div>
                    </div>
                    <p className="mt-1.5 font-body text-[12px] leading-relaxed text-muted">
                      {c.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Recommendations */}
          {scan.topRecommendations.length > 0 ? (
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-label text-muted">
                Top recommendations
              </div>
              <ol className="space-y-1">
                {scan.topRecommendations.map((rec, i) => (
                  <li
                    key={i}
                    className="flex gap-2 font-body text-[12px] leading-relaxed text-text"
                  >
                    <span className="shrink-0 font-mono text-[10px] text-muted">
                      {i + 1}.
                    </span>
                    {rec}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
