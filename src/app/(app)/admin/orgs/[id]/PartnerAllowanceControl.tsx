"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPartnerAllowanceAction } from "./actions";

/**
 * BL-ACCESS-REQUEST phase 3a — a customer's partner-user allowance on
 * /admin/orgs/[id]: the plan's number, this customer's own if set, and how
 * many are in use. A note is required and the change is audited.
 */
export function PartnerAllowanceControl(props: { organizationId: string; planValue: number; overrideValue: number | null; used: number }) {
  const router = useRouter();
  const [value, setValue] = useState(props.overrideValue === null ? "" : String(props.overrideValue));
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const effective = props.overrideValue ?? props.planValue;

  function save(next: number | null) {
    setError(null);
    if (next !== null && (!Number.isFinite(next) || next < 0)) return setError("Enter a whole number, 0 or more.");
    if (!note.trim()) return setError("Say why in the note.");
    start(async () => {
      const res = await setPartnerAllowanceAction({ organizationId: props.organizationId, value: next, note });
      if (!res.ok) return setError(res.error);
      setNote("");
      if (next === null) setValue("");
      router.refresh();
    });
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-layer/10 py-3">
      <div className="aur-label">Partner users</div>
      <div className="font-mono text-[11px] text-text">
        {props.used} of {effective} in use · plan includes {props.planValue}
        {props.overrideValue !== null ? ` · set for this customer: ${props.overrideValue}` : ""}. 0 means none; partner users are not team seats.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="aur-input w-28" type="number" min={0} step={1} value={value} onChange={(e) => setValue(e.target.value)} disabled={pending} placeholder={String(props.planValue)} aria-label="Partner users for this customer" />
        <input className="aur-input min-w-[14rem] flex-1" type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} disabled={pending} placeholder="Why (required)" aria-label="Note" />
        <button type="button" className="aur-btn aur-btn-ghost" disabled={pending || value === ""} onClick={() => save(Math.trunc(Number(value)))}>
          {pending ? "Saving…" : "Set for this customer"}
        </button>
        {props.overrideValue !== null ? (
          <button type="button" className="aur-link" disabled={pending} onClick={() => save(null)}>
            Use the plan&apos;s
          </button>
        ) : null}
      </div>
      {error ? <div className="font-mono text-[11px] text-red">{error}</div> : null}
    </div>
  );
}
