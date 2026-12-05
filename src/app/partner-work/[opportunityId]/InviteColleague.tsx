"use client";

import { useState } from "react";
import { createColleagueLinkAction } from "./actions";

/**
 * BL-ACCESS-REQUEST phase 4 (design §7.4) — "Invite a colleague" on the
 * Partner workspace's people section. Makes a one-use link to send a
 * colleague; the link is shown once (only its fingerprint is stored).
 */
export function InviteColleague({ opportunityId, customerName, open, max }: { opportunityId: string; customerName: string; open: number; max: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function make() {
    setBusy(true);
    setError(null);
    setCopied(false);
    const res = await createColleagueLinkAction({ opportunityId });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setLink({ url: res.url, expiresAt: res.expiresAt });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="font-body text-[13px] text-muted">
        Need a colleague on this opportunity? Make a link and send it to them. They ask with it, and {customerName}&apos;s admins decide.
        Each link works once, for 14 days. {open} of {max} unused links open.
      </p>
      <div>
        <button type="button" className="aur-btn aur-btn-ghost" onClick={make} disabled={busy || open >= max}>
          {busy ? "Making…" : "Invite a colleague"}
        </button>
      </div>
      {link ? (
        <div className="flex flex-col gap-2 border-t border-layer/10 pt-3">
          <label className="aur-label" htmlFor="colleague-link">
            Send this link to your colleague
          </label>
          <input id="colleague-link" className="aur-input font-mono text-[12px]" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="aur-btn aur-btn-primary" onClick={copy}>
              {copied ? "Copied" : "Copy link"}
            </button>
            <span className="font-mono text-[11px] text-subtle">Works once, until {link.expiresAt.slice(0, 10)}. Copy it now: it is not shown again.</span>
          </div>
        </div>
      ) : null}
      {error ? <div className="rounded-md border border-red/40 bg-red/10 px-3 py-2 font-mono text-[11px] text-red">{error}</div> : null}
    </div>
  );
}
