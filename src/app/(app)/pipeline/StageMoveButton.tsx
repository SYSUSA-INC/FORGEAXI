"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { OpportunityStage } from "@/db/schema";
import { movePipelineStageAction } from "./actions";

/** BL-PIPELINE-FLOW — "Move to Evaluate" and the like, beside a row on the Pipeline page. */
export function StageMoveButton({ opportunityId, from, label }: { opportunityId: string; from: OpportunityStage; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function move() {
    setError(null);
    start(async () => {
      const res = await movePipelineStageAction(opportunityId, from);
      if (!res.ok) setError(res.error);
      // BL-PIPELINE-FLOW (owner, 2026-12-03): "When the opportunity is moved
      // from Pipeline to Evaluate, it lands on the Evaluate page", the list
      // from which the opportunity opens as before.
      if (res.ok && res.to === "sources_sought") router.push("/pipeline/evaluate");
      else router.refresh();
    });
  }

  return (
    <span className="flex items-center gap-2">
      {error ? (
        <span role="alert" className="font-mono text-[11px] text-red">
          {error}
        </span>
      ) : null}
      <button type="button" className="aur-btn whitespace-nowrap px-2.5 py-1 text-[12px]" disabled={pending} onClick={move}>
        {pending ? "Moving…" : label}
      </button>
    </span>
  );
}
