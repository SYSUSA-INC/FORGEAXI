"use client";

import { useState } from "react";
import { ACCESS_REQUEST_CONFIRMED_MESSAGE } from "@/lib/access-request-logic";

/** BL-ACCESS-REQUEST phase 2a — the one button that confirms a request's address. */
export function ConfirmAccessButton({ id, token }: { id: string; token: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function confirm() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/access-request/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, token }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="mt-6 rounded-md border border-green/40 bg-green/10 px-4 py-3 text-sm text-text">
        {ACCESS_REQUEST_CONFIRMED_MESSAGE}
      </div>
    );
  }
  return (
    <div className="mt-6 flex flex-col gap-3">
      {error ? (
        <div role="alert" className="rounded-md border border-red/40 bg-red/10 px-3 py-2 text-xs text-red">
          {error}
        </div>
      ) : null}
      <button type="button" onClick={confirm} disabled={loading} className="aur-btn aur-btn-primary flex items-center justify-center py-3 text-sm disabled:opacity-60">
        {loading ? "Confirming…" : "Confirm my address"}
      </button>
    </div>
  );
}
