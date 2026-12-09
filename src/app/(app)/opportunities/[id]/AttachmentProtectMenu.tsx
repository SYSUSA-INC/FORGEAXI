"use client";

import { useState, useTransition } from "react";
import { UNPROTECT_REASON_MAX, UNPROTECT_REASON_MIN } from "@/lib/file-share-logic";
import { saveProtectionAction, unprotectAction } from "./attachment-actions";

export type TeamPerson = { id: string; name: string };

/**
 * BL-FILE-ACCESS part 2b (design §5.3) — for a lead of the opportunity,
 * the pricing role or an admin: **Protect** a companion document and
 * tick who else may open it; on a protected one, **People** changes that
 * list and **Unprotect** asks why. Admins, the pricing role and the
 * opportunity's leads always open a protected file, so they are not in
 * the list.
 */
export function AttachmentProtectMenu({
  opportunityId,
  fileId,
  fileName,
  isProtected,
  named,
  team,
}: {
  opportunityId: string;
  fileId: string;
  fileName: string;
  isProtected: boolean;
  named: string[];
  team: TeamPerson[];
}) {
  const [mode, setMode] = useState<"idle" | "people" | "unprotect">("idle");
  const [picked, setPicked] = useState<Set<string>>(new Set(named));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function open(next: "people" | "unprotect") {
    setPicked(new Set(named));
    setReason("");
    setError(null);
    setMode(next);
  }

  function save() {
    setError(null);
    start(async () => {
      const res = await saveProtectionAction({ opportunityId, fileId, userIds: [...picked] });
      if (res.ok) setMode("idle");
      else setError(res.error);
    });
  }

  function unprotect() {
    setError(null);
    start(async () => {
      const res = await unprotectAction({ opportunityId, fileId, reason });
      if (res.ok) setMode("idle");
      else setError(res.error);
    });
  }

  const titleId = `protect-${fileId}`;
  return (
    <span className="flex items-baseline gap-2 font-mono text-[11px]">
      {isProtected ? (
        <>
          <button type="button" onClick={() => open("people")} className="text-accent hover:underline">
            People{named.length ? ` (${named.length})` : ""}
          </button>
          <button type="button" onClick={() => open("unprotect")} className="text-accent hover:underline">
            Unprotect
          </button>
        </>
      ) : (
        <button type="button" onClick={() => open("people")} className="text-accent hover:underline">
          Protect
        </button>
      )}
      {mode !== "idle" ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-layer/40 p-4" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={() => setMode("idle")}>
          <div className="flex max-h-[80vh] w-full max-w-md flex-col rounded border border-layer/15 bg-paper p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <h2 id={titleId} className="break-words font-display text-[16px] font-semibold text-text">
              {mode === "unprotect" ? `Unprotect ${fileName}?` : isProtected ? `Who may open ${fileName}` : `Protect ${fileName}`}
            </h2>
            {mode === "unprotect" ? (
              <form
                className="mt-3 flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  unprotect();
                }}
              >
                <p className="font-body text-[12px] leading-[1.5] text-muted">
                  The whole team will be able to open it, its requirements return to the compliance matrix and the AI, and it can be shared with partners again. The reason is kept in the Audit Log.
                </p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={UNPROTECT_REASON_MAX}
                  rows={3}
                  placeholder="Why does this file no longer need protecting?"
                  aria-label="Reason for unprotecting"
                  className="rounded-sm border border-layer/15 bg-paper px-2 py-1 font-body text-[13px] text-text"
                />
                <span className="flex items-center gap-2">
                  <button type="submit" disabled={busy || reason.trim().length < UNPROTECT_REASON_MIN} className="aur-btn aur-btn-primary">
                    Unprotect
                  </button>
                  <button type="button" onClick={() => setMode("idle")} className="aur-btn aur-btn-ghost">
                    Cancel
                  </button>
                </span>
              </form>
            ) : (
              <div className="mt-3 flex min-h-0 flex-col gap-3">
                <p className="font-body text-[12px] leading-[1.5] text-muted">
                  {isProtected ? "" : "Only the people below, admins, the pricing role and this opportunity's team leads will open it. Partners never see it, so it is unshared now. Its requirements leave the compliance matrix and the AI. "}
                  Admins, the pricing role and the team leads always can; tick anyone else who may.
                </p>
                <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto">
                  {team.map((p) => (
                    <li key={p.id}>
                      <label className="flex items-center gap-2 font-body text-[13px] text-text">
                        <input
                          type="checkbox"
                          checked={picked.has(p.id)}
                          onChange={(e) => {
                            const next = new Set(picked);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            setPicked(next);
                          }}
                        />
                        {p.name}
                      </label>
                    </li>
                  ))}
                </ul>
                <span className="flex items-center gap-2">
                  <button type="button" disabled={busy} onClick={save} className="aur-btn aur-btn-primary">
                    {isProtected ? "Save" : "Protect"}
                  </button>
                  <button type="button" onClick={() => setMode("idle")} className="aur-btn aur-btn-ghost">
                    Cancel
                  </button>
                </span>
              </div>
            )}
            {error ? <p className="mt-2 font-body text-[12px] text-red">{error}</p> : null}
          </div>
        </div>
      ) : null}
    </span>
  );
}
