"use client";

import { useState, useTransition } from "react";
import { SHARE_NOTE_MAX, SHARE_REASON_MAX, SHARE_REASON_MIN } from "@/lib/file-share-logic";
import { decideShareRequestAction, setAttachmentSharedAction } from "./attachment-actions";

export type PendingShareRequest = { id: string; requestedByName: string; note: string; mine: boolean };

/**
 * BL-ACCESS-REQUEST phase 3b — the "Shared with partners" tick box on one
 * attachment. BL-FILE-ACCESS part 1 — a team lead (or an admin) shares at
 * once; anyone else's tick asks the leads, with an optional note; while a
 * request waits, leads see Approve and Reject (a rejection needs a
 * reason) and the others see "Waiting for approval"; a viewer cannot tick.
 */
export function AttachmentShareToggle({
  opportunityId,
  kind,
  fileId,
  shared,
  canTick,
  isLead,
  pending,
}: {
  opportunityId: string;
  kind: string;
  fileId: string;
  shared: boolean;
  canTick: boolean;
  isLead: boolean;
  pending: PendingShareRequest | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"idle" | "asking" | "rejecting">("idle");
  const [text, setText] = useState("");
  const [busy, start] = useTransition();

  function tick(next: boolean, note?: string) {
    setError(null);
    start(async () => {
      const res = await setAttachmentSharedAction({ opportunityId, kind, fileId, shared: next, note });
      if (!res.ok) setError(res.error);
      else {
        setMode("idle");
        setText("");
      }
    });
  }

  function decide(decision: "approved" | "rejected", reason?: string) {
    if (!pending) return;
    setError(null);
    start(async () => {
      const res = await decideShareRequestAction({ opportunityId, requestId: pending.id, decision, reason });
      if (!res.ok) setError(res.error);
      else {
        setMode("idle");
        setText("");
      }
    });
  }

  const err = error ? <span className="text-red"> · {error}</span> : null;

  if (!canTick) {
    return (
      <span className="flex items-center gap-1 font-mono text-[11px] text-subtle" title="Ask a team lead to share this file">
        <input type="checkbox" checked={shared} disabled readOnly aria-label="Shared with partners" />
        {shared ? "Shared with partners" : pending ? "Waiting for approval" : "Not shared with partners"}
      </span>
    );
  }

  if (pending && !shared) {
    const asked = pending.mine ? "You asked" : `${pending.requestedByName} asked`;
    return (
      <span className="flex flex-col items-end gap-1 font-mono text-[11px]">
        <span className="text-brass" title={pending.note ? `Note: ${pending.note}` : undefined}>
          Waiting for approval · {asked} to share with partners{pending.note ? ` · “${pending.note}”` : ""}
        </span>
        {isLead && mode !== "rejecting" ? (
          <span className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={() => decide("approved")} className="aur-btn aur-btn-primary">
              Approve
            </button>
            <button type="button" disabled={busy} onClick={() => setMode("rejecting")} className="aur-btn aur-btn-ghost">
              Reject
            </button>
          </span>
        ) : null}
        {isLead && mode === "rejecting" ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              decide("rejected", text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={SHARE_REASON_MAX}
              placeholder="Why not? The writer sees this."
              aria-label="Reason for rejecting"
              className="w-56 rounded-sm border border-layer/15 bg-paper px-2 py-0.5 text-text"
            />
            <button type="submit" disabled={busy || text.trim().length < SHARE_REASON_MIN} className="aur-btn aur-btn-primary">
              Reject
            </button>
            <button type="button" onClick={() => setMode("idle")} className="text-muted hover:text-text">
              Cancel
            </button>
          </form>
        ) : null}
        {pending.mine || !isLead ? (
          <button type="button" disabled={busy} onClick={() => tick(false)} className="text-accent hover:underline disabled:opacity-50">
            Withdraw the request
          </button>
        ) : null}
        {err}
      </span>
    );
  }

  if (mode === "asking") {
    return (
      <form
        className="flex flex-wrap items-center gap-2 font-mono text-[11px]"
        onSubmit={(e) => {
          e.preventDefault();
          tick(true, text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={SHARE_NOTE_MAX}
          placeholder="Why should partners see this file? (optional)"
          aria-label="Why should partners see this file"
          className="w-64 rounded-sm border border-layer/15 bg-paper px-2 py-0.5 text-text"
        />
        <button type="submit" disabled={busy} className="aur-btn aur-btn-primary">
          Ask a team lead
        </button>
        <button type="button" onClick={() => setMode("idle")} className="text-muted hover:text-text">
          Cancel
        </button>
        {err}
      </form>
    );
  }

  return (
    <label
      className="flex items-center gap-1 font-mono text-[11px] text-muted"
      title={isLead ? "Partner users on this opportunity can open a shared file from their Partner workspace" : "A team lead approves before partners can open this file"}
    >
      <input
        type="checkbox"
        checked={shared}
        disabled={busy}
        onChange={(e) => {
          if (e.target.checked && !isLead) setMode("asking");
          else tick(e.target.checked);
        }}
      />
      Shared with partners
      {err}
    </label>
  );
}
