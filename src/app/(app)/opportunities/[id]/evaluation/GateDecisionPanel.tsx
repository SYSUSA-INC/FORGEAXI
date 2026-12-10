"use client";

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { closeOpportunityAction } from "../evaluation-actions";

type Outcome = "no_bid" | "lost";

/**
 * BL-STAB-14b item 4 (owner, 2026-12-10) — from Capture on, the only
 * stage change here is walking away: No bid or Lost, with the reason.
 * Moving on is the Pipeline's Move button; the Go / No-Go call is Decide.
 */
export function GateDecisionPanel({ opportunityId }: { opportunityId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reasoning, setReasoning] = useState("");
  const [outcome, setOutcome] = useState<Outcome>("no_bid");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (reasoning.trim().length < 10) {
      setError("Say why, in a sentence (10 characters at least).");
      return;
    }
    startTransition(async () => {
      const res = await closeOpportunityAction(opportunityId, outcome, reasoning);
      if (!res.ok) return setError(res.error);
      setReasoning("");
      router.refresh();
    });
  }

  return (
    <Panel title="Walk away" eyebrow="No bid or lost">
      <p className="mb-3 font-body text-[12px] leading-[1.5] text-muted">
        To move this pursuit on, use <strong>Move</strong> on the Pipeline page. Here you close it: a no-bid, or a loss before an outcome was recorded.
      </p>
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <div>
          <label className="aur-label">Close as</label>
          <select className="aur-input" value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            <option value="no_bid">No bid</option>
            <option value="lost">Lost</option>
          </select>
        </div>
        <div>
          <label className="aur-label">Reason</label>
          <textarea
            className="aur-input min-h-[100px] resize-y"
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
            placeholder="Why are we walking away? Who approved?"
          />
        </div>
        {error ? (
          <div className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">{error}</div>
        ) : null}
        <button type="submit" disabled={pending} className="aur-btn aur-btn-danger py-2.5 text-sm disabled:opacity-60">
          {pending ? "Saving…" : "Close the pursuit"}
        </button>
      </form>
    </Panel>
  );
}
