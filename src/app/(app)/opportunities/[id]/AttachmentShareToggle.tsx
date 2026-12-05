"use client";

import { useState, useTransition } from "react";
import { setAttachmentSharedAction } from "./attachment-actions";

/** BL-ACCESS-REQUEST phase 3b — the "Shared with partners" tick box on one attachment. */
export function AttachmentShareToggle({ opportunityId, kind, fileId, shared }: { opportunityId: string; kind: string; fileId: string; shared: boolean }) {
  const [on, setOn] = useState(shared);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function toggle(next: boolean) {
    setError(null);
    setOn(next);
    start(async () => {
      const res = await setAttachmentSharedAction({ opportunityId, kind, fileId, shared: next });
      if (!res.ok) {
        setOn(!next);
        setError(res.error);
      }
    });
  }
  return (
    <label className="flex items-center gap-1 font-mono text-[11px] text-muted" title="Partner users on this opportunity can open a shared file from their Partner workspace">
      <input type="checkbox" checked={on} disabled={pending} onChange={(e) => toggle(e.target.checked)} />
      Shared with partners
      {error ? <span className="text-red"> · {error}</span> : null}
    </label>
  );
}
