"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { decideHeldAccessRequestAction } from "./access-request-actions";

export type HeldAccessRequestView = {
  id: string;
  name: string;
  email: string;
  emailDomain: string;
  jobTitle: string;
  note: string;
  confirmedAt: string | null;
  claimants: { id: string; name: string }[];
};

const OUTCOME: Record<string, string> = {
  open: "routed to its environment's admins",
  unrouted: "no environment lists the domain now, so it was closed and the person emailed",
  already_member: "the person already has access there, and was emailed so",
  duplicate: "an open request from the same person was already waiting there",
  refused_recent: "that environment rejected the person in the last 30 days, so it was closed",
  closed: "closed; the person was emailed that their address could not be matched",
};

/**
 * BL-ACCESS-REQUEST phase 2b part 2 (design §4.3) — access requests held
 * because more than one active environment lists the address's domain.
 * The person has not been told anything. Fix the domains on the tenant
 * pages, then Route again; or Close the request.
 */
export function HeldAccessRequestsPanel({ requests }: { requests: HeldAccessRequestView[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function decide(r: HeldAccessRequestView, action: "route" | "close") {
    if (action === "close" && !window.confirm(`Close the request from ${r.email}? They are emailed that their address could not be matched to a company.`)) return;
    setError(null);
    setNotice(null);
    setBusyId(r.id);
    const res = await decideHeldAccessRequestAction({ requestId: r.id, action });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(`${r.email}: ${OUTCOME[res.decision] ?? res.decision}.`);
    router.refresh();
  }

  return (
    <Panel
      title="Held access requests"
      eyebrow={requests.length === 0 ? "Nothing held" : `${requests.length} held for you`}
    >
      <p className="mb-3 font-body text-[12px] leading-relaxed text-muted">
        These people asked to join their company, but more than one active environment lists
        their email domain, so the request could not go to one set of admins. They have not been
        told anything. Remove the domain from every environment but its owner on the tenant pages,
        then Route again.
      </p>
      {error ? <p className="mb-3 font-mono text-[11px] text-red">{error}</p> : null}
      {notice ? <p className="mb-3 font-mono text-[11px] text-green">{notice}</p> : null}
      {requests.length === 0 ? (
        <div className="font-mono text-[11px] text-muted">No access requests are held.</div>
      ) : (
        <ul className="flex flex-col divide-y divide-layer/10">
          {requests.map((r) => (
            <li key={r.id} className="grid grid-cols-1 items-center gap-2 py-3 md:grid-cols-[1fr_auto_auto]">
              <div className="min-w-0">
                <div className="truncate font-mono text-[12px] text-text">
                  {r.name} <span className="text-muted">·</span> {r.email}
                  {r.jobTitle ? <span className="text-muted"> · {r.jobTitle}</span> : null}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-muted">
                  {r.emailDomain} is listed by{" "}
                  {r.claimants.length === 0
                    ? "no active environment now"
                    : r.claimants.map((c, i) => (
                        <span key={c.id}>
                          {i > 0 ? ", " : ""}
                          <Link href={`/admin/orgs/${c.id}`} className="underline-offset-2 hover:underline">
                            {c.name}
                          </Link>
                        </span>
                      ))}
                  {r.confirmedAt ? ` · asked ${new Date(r.confirmedAt).toLocaleDateString()}` : null}
                </div>
                {r.note ? <p className="mt-1 whitespace-pre-wrap font-body text-[12px] text-muted">{r.note}</p> : null}
              </div>
              <button type="button" className="aur-btn aur-btn-primary" disabled={busyId === r.id} onClick={() => decide(r, "route")}>
                {busyId === r.id ? "…" : "Route again"}
              </button>
              <button type="button" className="aur-btn aur-btn-ghost" disabled={busyId === r.id} onClick={() => decide(r, "close")}>
                Close
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
