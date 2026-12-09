"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeFromPipelineAction } from "./actions";

/**
 * BL-SCOUT-UNDO-ADD — take back an "Add to pipeline" from Scout: "Remove
 * from pipeline" on the opportunity, "Undo" on the Pipeline page's
 * "Added to the pipeline" line. Asks first; then the person lands back
 * on Scout, where the find is waiting again.
 */
export function RemoveFromPipelineButton({ opportunityId, title, variant }: { opportunityId: string; title: string; variant: "button" | "link" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    if (!window.confirm(`Take "${title}" out of the pipeline? It is filed under Canceled pursuit as "Added by mistake" and its find goes back to Scout. Nothing is deleted.`)) return;
    setError(null);
    start(async () => {
      const res = await removeFromPipelineAction(opportunityId);
      if (!res.ok) {
        setError(res.error);
        router.refresh();
        return;
      }
      router.push("/pipeline/identify?tab=scout");
    });
  }

  return (
    <>
      <button
        type="button"
        className={variant === "link" ? "aur-link font-medium" : "aur-btn"}
        disabled={pending}
        onClick={remove}
        title="Added by mistake? Takes it out of the pipeline and puts the find back in Scout."
      >
        {pending ? "Removing…" : variant === "link" ? "Undo" : "Remove from pipeline"}
      </button>
      {error ? (
        <span role="alert" className="ml-2 font-mono text-[11px] text-red">
          {error}
        </span>
      ) : null}
    </>
  );
}
