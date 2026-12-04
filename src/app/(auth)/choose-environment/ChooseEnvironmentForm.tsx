"use client";

import { useState } from "react";
import { safeRedirectTarget } from "@/lib/safe-redirect";
import { chooseEnvironmentAction } from "./actions";

type Choice = { id: string; name: string; role: string; lastUsed: boolean };

/**
 * BL-ACCESS-REQUEST phase 1 — one card per environment. The chosen one
 * opens with a full page load, so nothing from another stays in the browser.
 */
export function ChooseEnvironmentForm({ choices, callbackUrl }: { choices: Choice[]; callbackUrl?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(id: string) {
    setError(null);
    setBusy(id);
    const res = await chooseEnvironmentAction({ environmentId: id });
    if (!res.ok) {
      setBusy(null);
      setError(res.error);
      return;
    }
    window.location.assign(safeRedirectTarget(callbackUrl));
  }

  return (
    <div className="mt-6">
      <ul className="flex flex-col gap-2">
        {choices.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose(c.id)}
              className="flex w-full items-center justify-between gap-3 rounded-md border border-layer/15 bg-paper px-4 py-3 text-left transition-colors hover:border-cobalt focus-visible:outline focus-visible:outline-2 focus-visible:outline-cobalt disabled:opacity-60"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-text">{c.name}</span>
                <span className="block font-mono text-[11px] text-muted">{roleLabel(c.role)}</span>
              </span>
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-label text-cobalt">
                {busy === c.id ? "Opening…" : c.lastUsed ? "Last used" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error ? (
        <div role="alert" className="mt-4 rounded-md border border-red/40 bg-red/10 px-3 py-2 font-mono text-[11px] text-red">
          {error}
        </div>
      ) : null}
    </div>
  );
}

function roleLabel(role: string): string {
  if (role === "admin") return "Administrator";
  return role.charAt(0).toUpperCase() + role.slice(1).replace(/_/g, " ");
}
