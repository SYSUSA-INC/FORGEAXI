"use client";

import { FormEvent, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { OpportunityEvaluation } from "@/db/schema";
import {
  EVALUATION_DIMENSIONS,
  evaluationRollup,
} from "@/lib/evaluation-types";
import {
  changedFromAuto,
  effectiveScores,
  MANUAL_REASON_MAX,
  MANUAL_REASON_MIN,
  type AutoScores,
  type EvaluationScoreKey,
} from "@/lib/evaluation-auto";
import { saveEvaluationAction } from "../evaluation-actions";
import { THEME } from "@/lib/theme-colors";

/**
 * BL-EVAL-AUTO — each score starts at its calculated value (from the
 * capability matrix, past performance and the usual contract size) and
 * stays editable. A score moved away from its calculated value opens a
 * pop-up on Save asking why; the reason is kept with the evaluation and in
 * the audit log (convention 16).
 */
export function EvaluationForm({
  opportunityId,
  initial,
  auto,
}: {
  opportunityId: string;
  initial: OpportunityEvaluation | null;
  auto: AutoScores;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const manual = useMemo(() => initial?.manualScores ?? {}, [initial]);

  const [scores, setScores] = useState<Record<EvaluationScoreKey, number>>(() =>
    effectiveScores(
      {
        strategicFit: initial?.strategicFit ?? 50,
        customerRelationship: initial?.customerRelationship ?? 50,
        competitivePosture: initial?.competitivePosture ?? 50,
        resourceAvailability: initial?.resourceAvailability ?? 50,
        financialAttractiveness: initial?.financialAttractiveness ?? 50,
      },
      auto,
      manual,
    ),
  );
  const [rationale, setRationale] = useState(initial?.rationale ?? "");
  const [askWhy, setAskWhy] = useState<EvaluationScoreKey[] | null>(null);
  const [reasons, setReasons] = useState<Partial<Record<EvaluationScoreKey, string>>>({});

  const rollup = useMemo(() => evaluationRollup(scores), [scores]);

  const verdict =
    rollup >= 70 ? "Strong pursue" : rollup >= 50 ? "Watch" : "Consider no-bid";
  const verdictColor =
    rollup >= 70 ? THEME.green : rollup >= 50 ? THEME.brass : THEME.red;

  const labelOf = (k: EvaluationScoreKey) => EVALUATION_DIMENSIONS.find((d) => d.key === k)?.label ?? k;

  function save(withReasons: Partial<Record<EvaluationScoreKey, string>>) {
    setError(null);
    setSuccess(false);
    startTransition(async () => {
      const res = await saveEvaluationAction({
        opportunityId,
        rationale,
        ...scores,
        reasons: withReasons,
      });
      if (!res.ok) {
        if (res.needReasons?.length) setAskWhy(res.needReasons);
        return setError(res.error);
      }
      setAskWhy(null);
      setReasons({});
      setSuccess(true);
      router.refresh();
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const changed = changedFromAuto(scores, auto, manual);
    if (changed.length > 0) {
      setError(null);
      setAskWhy(changed);
      return;
    }
    save({});
  }

  const reasonsOk = (askWhy ?? []).every((k) => (reasons[k] ?? "").trim().length >= MANUAL_REASON_MIN);

  return (
    <form className="flex flex-col gap-5" onSubmit={onSubmit}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-label text-muted">
            Rollup score
          </div>
          <div
            className="mt-1 font-display text-4xl font-semibold tabular-nums"
            style={{ color: verdictColor }}
          >
            {rollup}
            <span className="ml-2 text-[13px] font-mono font-normal uppercase tracking-label">
              / 100
            </span>
          </div>
          <div
            className="mt-1 font-mono text-[11px] uppercase tracking-label"
            style={{ color: verdictColor }}
          >
            {verdict}
          </div>
        </div>
      </div>
      <p className="font-body text-[12px] leading-[1.5] text-muted">
        Scores are calculated from the Capability Matrix, your past performance and the size of contracts you usually win. You can change any of them; ForgeAXI asks why when you save.
      </p>

      <div className="flex flex-col gap-4">
        {EVALUATION_DIMENSIONS.map((d) => {
          const value = scores[d.key];
          const a = auto[d.key];
          const byHand = a.value != null && value !== a.value;
          const kept = manual[d.key];
          return (
            <div key={d.key}>
              <div className="flex items-center justify-between gap-2">
                <label className="aur-label" htmlFor={`score-${d.key}`}>{d.label}</label>
                <span className="font-mono text-[12px] tabular-nums text-text">
                  {value}
                </span>
              </div>
              <input
                id={`score-${d.key}`}
                type="range"
                min={0}
                max={100}
                value={value}
                onChange={(e) =>
                  setScores((s) => ({
                    ...s,
                    [d.key]: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full accent-cobalt"
              />
              <div className="mt-0.5 font-mono text-[10px] text-muted">
                {d.description}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10px]">
                {a.value != null ? (
                  <span className="text-muted">
                    Calculated {a.value}: {a.basis}
                  </span>
                ) : (
                  <span className="text-muted">Not calculated: {a.basis}</span>
                )}
                {byHand ? (
                  <>
                    <span className="text-brass">
                      {kept && kept.value === value ? `Set by hand: ${kept.reason}` : "Changed by hand"}
                    </span>
                    <button
                      type="button"
                      className="font-mono text-[10px] text-cobalt underline"
                      onClick={() => setScores((s) => ({ ...s, [d.key]: a.value! }))}
                    >
                      Use calculated
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <label className="aur-label">Rationale</label>
        <textarea
          className="aur-input min-h-[100px] resize-y"
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
          placeholder="Notes on why you scored each dimension this way…"
        />
      </div>

      {error && !askWhy ? (
        <div className="rounded-md border border-red/40 bg-red/10 px-3 py-2 font-mono text-[11px] text-red">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-md border border-green/40 bg-green/10 px-3 py-2 font-mono text-[11px] text-green">
          Evaluation saved.
        </div>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="aur-btn aur-btn-primary text-sm disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save evaluation"}
        </button>
      </div>

      {askWhy ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-layer/40 p-4" role="alertdialog" aria-modal="true" aria-labelledby="eval-why-title">
          <div className="w-full max-w-md rounded border border-layer/15 bg-paper p-5 shadow-lg">
            <h2 id="eval-why-title" className="font-display text-[16px] font-semibold text-text">
              {askWhy.length === 1 ? "A score was changed from its calculated value" : "Scores were changed from their calculated values"}
            </h2>
            <div className="mt-3 flex flex-col gap-3">
              {askWhy.map((k) => (
                <label key={k} className="block">
                  <span className="aur-label">
                    Why is {labelOf(k)} {scores[k]} and not {auto[k].value}? (at least {MANUAL_REASON_MIN} characters)
                  </span>
                  <textarea
                    className="aur-input mt-1 min-h-[70px]"
                    maxLength={MANUAL_REASON_MAX}
                    value={reasons[k] ?? ""}
                    onChange={(e) => setReasons((r) => ({ ...r, [k]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <p className="mt-1 font-body text-[12px] leading-[1.5] text-muted">Your reason is kept with the evaluation and in the audit log.</p>
            {error ? <p className="mt-2 font-mono text-[11px] text-red">{error}</p> : null}
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setAskWhy(null)}>
                Go back
              </button>
              <button type="button" className="aur-btn aur-btn-primary" disabled={pending || !reasonsOk} onClick={() => save(reasons)}>
                {pending ? "Saving…" : "Save with these reasons"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
