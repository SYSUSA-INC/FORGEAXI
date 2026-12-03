"use client";

import { useEffect, useState, useTransition } from "react";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import { StubModeBanner } from "@/components/ui/StubModeBanner";
import type { BriefFeedback, StoredBrief } from "@/lib/brief-logic";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { setPipelineBriefFeedbackAction, startPipelineBriefAction } from "./actions";

/**
 * BL-AIP-7a — the pipeline brief: stored (the last one shows on load),
 * grounded in the model's track record and the organization's loss
 * intelligence, with priorities, risks and the reader's feedback.
 * BL-STAB-15 part 2b — it is written in the background: the click returns
 * at once, the page stays free, and the panel shows it when it is done.
 */
export function PipelineBriefPanel({ organizationId, initial, initialJob = null }: { organizationId: string; initial: StoredBrief | null; initialJob?: AiJobView | null }) {
  const [pending, startTransition] = useTransition();
  const [brief, setBrief] = useState<StoredBrief | null>(initial);
  // The page refreshes when the job is done: show the brief it brings.
  useEffect(() => setBrief(initial), [initial]);
  const [error, setError] = useState<string | null>(null);
  const job = useAiJob({ kind: "pipeline_brief", resourceId: organizationId, initial: initialJob });

  function generate(force: boolean) {
    setError(null);
    void job.start(() => startPipelineBriefAction({ force }));
  }

  function feedback(value: BriefFeedback) {
    if (!brief) return;
    startTransition(async () => {
      const res = await setPipelineBriefFeedbackAction(brief.id, value);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setBrief({ ...brief, feedback: value });
    });
  }

  return (
    <Panel
      title="Pipeline brief"
      eyebrow="Stored daily take on your portfolio, grounded in your loss intelligence"
      actions={
        <button
          type="button"
          className={`aur-btn ${brief ? "aur-btn-ghost" : "aur-btn-primary"}`}
          disabled={pending || job.starting || job.open}
          onClick={() => generate(!!brief)}
        >
          {job.starting ? "Starting…" : job.open ? "Reading the pipeline…" : brief ? "Regenerate" : "Generate brief"}
        </button>
      }
    >
      {error ? (
        <div className="mb-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {error}
        </div>
      ) : null}
      <div className="mb-3">
        <AiJobStatus job={job.job} error={job.error} align="left" />
      </div>

      {!brief ? (
        <p className="font-body text-[13px] leading-relaxed text-muted">
          Click <span className="text-text">Generate brief</span> for a 4–7 sentence take on your
          active opportunities and proposals — what to chase, what to abandon, what is at risk
          this week — with the PWin model&apos;s track record and the patterns you have lost on
          in view. Briefs are kept; a new one is written when the pipeline changes.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="font-body text-[14px] leading-relaxed text-text whitespace-pre-wrap">
            {brief.text}
          </div>
          {brief.nextActions.length > 0 ? (
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
                Priorities this week
              </div>
              <ul className="list-disc space-y-0.5 pl-5 font-body text-[13px] text-text">
                {brief.nextActions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {brief.signals.length > 0 ? (
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-subtle">
                Risks
              </div>
              <ul className="list-disc space-y-0.5 pl-5 font-body text-[13px] text-text">
                {brief.signals.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-layer/10 pt-3 font-mono text-[10px] uppercase tracking-label text-subtle">
            <span>
              {brief.stubbed ? <StubModeBanner variant="inline" /> : null}
              <span className="text-muted">Model:</span>{" "}
              <span className="text-text normal-case">{brief.model || "—"}</span>{" "}
              <span className="text-muted">· Generated:</span>{" "}
              <span className="text-text normal-case">{new Date(brief.createdAt).toLocaleString()}</span>
            </span>
            <span className="flex items-center gap-1 normal-case tracking-normal">
              <span className="text-muted">Was this useful?</span>
              <button
                type="button"
                className={`aur-btn aur-btn-ghost ${brief.feedback === "useful" ? "text-emerald-300" : ""}`}
                disabled={pending}
                onClick={() => feedback("useful")}
              >
                Yes
              </button>
              <button
                type="button"
                className={`aur-btn aur-btn-ghost ${brief.feedback === "not_useful" ? "text-rose-300" : ""}`}
                disabled={pending}
                onClick={() => feedback("not_useful")}
              >
                No
              </button>
            </span>
          </div>
        </div>
      )}
    </Panel>
  );
}
