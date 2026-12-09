"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import type { DocScore, RunSummary } from "@/lib/extraction-eval-logic";
import { CANDIDATE_MODELS } from "@/lib/model-choice";
import { requestAnswer } from "@/lib/plain-request";
import type { ExtractionEvalStepResult } from "./actions";

export type EvalRunRow = {
  id: string;
  status: string;
  createdAt: string;
  model: string;
  requestedModel: string;
  promptVersions: Record<string, string>;
  docsTotal: number;
  results: DocScore[];
  summary: Partial<RunSummary>;
  error: string;
};

const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 100)}%`);

/**
 * BL-AIX Phase 1e-3 — extraction accuracy against the approved gold
 * documents, one row per run, keyed by the extraction and review prompt
 * versions and the model. BL-STAB-15 part 5c — each step is a plain
 * request, so the page is not held while it scores.
 */
export function AccuracyPanel({ runs, approvedDocs }: { runs: EvalRunRow[]; approvedDocs: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [candidate, setCandidate] = useState("");
  const running = runs.find((r) => r.status === "running");

  function run() {
    setNote(null);
    startTransition(async () => {
      for (;;) {
        const res = await requestAnswer<ExtractionEvalStepResult>("/api/admin/gold-set/accuracy", { model: candidate });
        if (!res.ok) {
          setNote(res.error);
          break;
        }
        setNote(`${res.docsDone} of ${res.docsTotal} documents scored`);
        if (res.done) break;
      }
      router.refresh();
    });
  }

  return (
    <Panel
      title="Extraction accuracy"
      eyebrow={`${approvedDocs} approved document${approvedDocs === 1 ? "" : "s"}`}
      actions={
        <span className="flex items-center gap-2">
          {running ? null : (
            <>
              <input
                list="accuracy-candidate-models"
                value={candidate}
                onChange={(e) => setCandidate(e.target.value)}
                placeholder="Model: default"
                aria-label="Candidate model for this run"
                className="aur-input w-44 text-[11px]"
              />
              <datalist id="accuracy-candidate-models">
                {CANDIDATE_MODELS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </>
          )}
          <button type="button" className="aur-btn aur-btn-primary disabled:opacity-60" disabled={pending || approvedDocs === 0} onClick={run}>
            {pending ? "Running…" : running ? "Continue run" : "Run accuracy check"}
          </button>
        </span>
      }
    >
      <p className="mb-3 font-body text-[13px] leading-[1.5] text-muted">
        Reads every approved document exactly as intake reads a solicitation (the requirement sweep, then the AI review) and
        scores it against the expert&rsquo;s annotations: requirement recall (target 98%) and precision, page and format limits
        captured (target 100%), Section M factors found and kept in order (from the dedicated Section L and M passes when the
        document has those sections), and the share of extracted requirements the document
        says word for word (the rest are paraphrased or misread). Compare runs across prompt versions and models:
        name a candidate model to run the check on it without changing any default.
        Keep this page open while it runs; Continue picks up where it stopped. AI usage counts against your own organisation.
      </p>
      {note ? <p className="mb-3 font-mono text-[11px] text-text">{note}</p> : null}
      {runs.length === 0 ? (
        <p className="font-mono text-[11px] text-muted">No runs yet.</p>
      ) : (
        <table className="aur-table">
          <thead>
            <tr>
              <th>When</th>
              <th title="Requirement sweep / AI review / Sections L and M">Prompts · model</th>
              <th className="text-right">Docs</th>
              <th className="text-right">Recall</th>
              <th className="text-right">Precision</th>
              <th className="text-right">Limits</th>
              <th className="text-right">Factors</th>
              <th className="text-right">Order</th>
              <th className="text-right" title="Extracted requirements found word for word in the document">Verbatim</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <RunRows key={r.id} run={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function RunRows({ run, open, onToggle }: { run: EvalRunRow; open: boolean; onToggle: () => void }) {
  const s = run.summary;
  return (
    <>
      <tr className="cursor-pointer hover:bg-layer/[0.03]" onClick={onToggle}>
        <td className="font-mono text-[12px] text-muted">{run.createdAt.slice(0, 16).replace("T", " ")}</td>
        <td className="text-text">
          {run.promptVersions.solicitation_extract ?? "—"} / {run.promptVersions.solicitation_review ?? "—"}
          {run.promptVersions.solicitation_structure ? ` / ${run.promptVersions.solicitation_structure}` : ""}
          <span className="text-muted">
            {" "}· {run.model || "—"}
            {run.requestedModel ? " (candidate)" : ""}
          </span>
          {run.status !== "done" ? <span className={run.status === "failed" ? "text-rose" : "text-gold"}> · {run.status}</span> : null}
        </td>
        <td className="text-right font-mono text-[12px] tabular-nums">
          {run.results.length}/{run.docsTotal}
        </td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.requirementRecall)}</td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.requirementPrecision)}</td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.pageLimitCapture)}</td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.factorRecall)}</td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.factorOrder)}</td>
        <td className="text-right font-mono text-[12px] tabular-nums text-text">{pct(s.verbatim)}</td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={9}>
            {run.error ? <p className="mb-2 text-rose">{run.error}</p> : null}
            <ul className="flex flex-col gap-3 text-muted">
              {run.results.map((d) => (
                <li key={d.docId}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-text">{d.title}</span>
                    <span className="tabular-nums">
                      recall {pct(d.requirementRecall)} ({d.goldRequirements} gold) · precision {pct(d.requirementPrecision)} ({d.extractedRequirements}{" "}
                      extracted) · limits {pct(d.pageLimitCapture)} · factors {pct(d.factorRecall)} · order {pct(d.factorOrder)}
                      {d.verbatim !== undefined ? ` · verbatim ${pct(d.verbatim)}` : ""}
                      {d.windowsFailed ? ` · ${d.windowsFailed} step${d.windowsFailed === 1 ? "" : "s"} failed` : ""}
                    </span>
                  </div>
                  {d.missed.length > 0 ? (
                    <ul className="mt-1 flex flex-col gap-0.5 pl-3">
                      {d.missed.map((m, i) => (
                        <li key={i}>
                          <span className="text-gold">missed {m.kind.replace("_", " ")}:</span> {m.text}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </td>
        </tr>
      ) : null}
    </>
  );
}
