"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import type { OpportunityStage } from "@/db/schema";
import { movePipelineStageAction } from "./actions";

/** BL-PIPELINE-FLOW — "Move to Evaluate" and the like, beside a row on the Pipeline page. */
export function StageMoveButton({ opportunityId, from, label }: { opportunityId: string; from: OpportunityStage; label: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function move() {
    setError(null);
    start(async () => {
      const res = await movePipelineStageAction(opportunityId, from);
      if (!res.ok) {
        setError(res.error);
        router.refresh();
        return;
      }
      // BL-PIPELINE-FLOW (owner, 2026-12-03): the person stays on the Pipeline
      // page; the opportunity shows under the stage it is in now, first in
      // its list and marked "Moved to Evaluate" (or the stage it reached).
      const q = new URLSearchParams(params?.toString() ?? "");
      q.delete("added");
      q.set("moved", opportunityId);
      router.replace(`/pipeline?${q.toString()}`, { scroll: false });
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
