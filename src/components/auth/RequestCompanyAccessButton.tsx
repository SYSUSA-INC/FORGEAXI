"use client";

import { useState, useTransition } from "react";
import { requestCompanyAccessAction } from "@/app/(app)/account-access-actions";

/**
 * BL-ACCESS-REQUEST phase 2b part 2 (design §4.2) — the account menu's
 * "Request access to my company". One click asks; the answer is the
 * same sentence the confirmation page shows, whatever happened.
 */
export function RequestCompanyAccessButton() {
  const [pending, start] = useTransition();
  const [answer, setAnswer] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);

  function ask() {
    start(async () => {
      const res = await requestCompanyAccessAction();
      setAnswer(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
      setOpen(true);
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={ask}
        disabled={pending || answer?.ok === true}
        title="Ask your company's ForgeAXI admin to add you to its environment"
        className="ml-1 rounded-md border border-layer/10 bg-layer/[0.02] px-2 py-1 font-mono text-[10px] uppercase tracking-label text-muted transition-colors hover:border-layer/20 hover:text-text disabled:opacity-60"
      >
        {pending ? (
          "Asking…"
        ) : answer?.ok ? (
          "Asked"
        ) : (
          <>
            Request access<span className="hidden sm:inline"> to my company</span>
          </>
        )}
      </button>
      {answer && open ? (
        <div
          role="status"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-layer/15 bg-paper p-3 shadow-lg"
        >
          <p className={`font-body text-[12px] leading-relaxed ${answer.ok ? "text-text" : "text-red"}`}>{answer.text}</p>
          <button type="button" className="aur-link mt-2 font-mono text-[10px] uppercase tracking-label" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
