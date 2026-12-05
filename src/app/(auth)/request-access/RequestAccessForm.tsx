"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ACCESS_REQUEST_LIMITS, ACCESS_REQUEST_SENT_MESSAGE, partnerRequestSentMessage } from "@/lib/access-request-logic";

/**
 * BL-ACCESS-REQUEST phase 2a — the Request access form. Like the trial
 * form it sends how long it was open and a hidden field people never
 * see. After any accepted submission it shows one sentence, whatever
 * the address (decision 5).
 *
 * Phase 4: with `partnerLink`, the same form serves a partner colleague's
 * request link; it is sent with the link and goes to the customer it names.
 */
export function RequestAccessForm({ partnerLink }: { partnerLink?: { token: string; customerName: string } } = {}) {
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [note, setNote] = useState("");
  const [companyUrl, setCompanyUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(partnerLink ? "/api/access-request/partner" : "/api/access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          name,
          jobTitle,
          note,
          companyUrl,
          ...(partnerLink ? { token: partnerLink.token } : {}),
          elapsedMs: openedAt.current ? Date.now() - openedAt.current : null,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="mt-6 rounded-md border border-green/40 bg-green/10 px-4 py-3 text-sm text-text">
        {partnerLink ? partnerRequestSentMessage(partnerLink.customerName) : ACCESS_REQUEST_SENT_MESSAGE}
      </div>
    );
  }

  return (
    <form className="mt-6 flex flex-col gap-3" onSubmit={onSubmit}>
      <div>
        <label className="aur-label" htmlFor="ar-email">
          {partnerLink ? "Email" : "Work email"}
        </label>
        <input id="ar-email" className="aur-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <div className="mt-1 font-mono text-[10px] text-muted">
          {partnerLink ? "We send a link to this address to confirm it is yours." : "Your company address: it decides whose admin gets the request."}
        </div>
      </div>
      <div>
        <label className="aur-label" htmlFor="ar-name">
          Name
        </label>
        <input id="ar-name" className="aur-input" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
      </div>
      <div>
        <label className="aur-label" htmlFor="ar-title">
          Job title (optional)
        </label>
        <input
          id="ar-title"
          className="aur-input"
          type="text"
          autoComplete="organization-title"
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
          maxLength={ACCESS_REQUEST_LIMITS.titleMax}
        />
      </div>
      <div>
        <label className="aur-label" htmlFor="ar-note">
          {partnerLink ? `A note to ${partnerLink.customerName}'s admins (optional)` : "A note to your admin (optional)"}
        </label>
        <textarea id="ar-note" className="aur-input min-h-[90px]" value={note} onChange={(e) => setNote(e.target.value)} maxLength={ACCESS_REQUEST_LIMITS.noteMax} />
        <div className="mt-1 text-right font-mono text-[10px] text-muted">
          {note.length}/{ACCESS_REQUEST_LIMITS.noteMax}
        </div>
      </div>

      {/* Hidden from people (and screen readers); scripts fill it in. */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label>
          Company website
          <input type="text" name="companyUrl" tabIndex={-1} autoComplete="off" value={companyUrl} onChange={(e) => setCompanyUrl(e.target.value)} />
        </label>
      </div>

      {error ? (
        <div role="alert" className="rounded-md border border-red/40 bg-red/10 px-3 py-2 text-xs text-red">
          {error}
        </div>
      ) : null}

      <button type="submit" disabled={loading} className="aur-btn aur-btn-primary mt-2 flex items-center justify-center py-3 text-sm disabled:opacity-60">
        {loading ? "Sending…" : "Request access"}
      </button>
    </form>
  );
}
