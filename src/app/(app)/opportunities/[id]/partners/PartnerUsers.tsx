"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PartnerMemberView } from "@/lib/partner-users";
import { decidePartnerUserAction, makePartnerUserAction, revokePartnerUserAction } from "./actions";

/**
 * BL-ACCESS-REQUEST phase 3a (design §7.3, §7.5) — a partner's people who
 * work in ForgeAXI, under the partner's row, beside today's quick-answer
 * link. Admins make partner users, approve, reject and remove access;
 * anyone else asks, and the partner hears nothing until an admin approves
 * (owner, 2026-12-04).
 */
export function PartnerUsers(props: {
  opportunityId: string;
  partnerId: string;
  partnerName: string;
  members: PartnerMemberView[];
  isAdmin: boolean;
  allowanceLine: string;
  defaultEmail: string;
  defaultName: string;
  /** BL-TENANT-AUDIT 2026-12 (C-2): the environment is ITAR-restricted, so giving access asks for the US-person tick. */
  itarRestricted: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; inviteUrl?: string | null } | null>(null);
  const [form, setForm] = useState<{ email: string; name: string } | null>(null);
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null);
  const [approving, setApproving] = useState<{ id: string; attest: boolean } | null>(null);
  const [attest, setAttest] = useState(false);
  const attestLabel = "I confirm this person is a US person. This environment is ITAR-restricted; the confirmation is recorded with my name.";

  function run(fn: () => Promise<{ ok: true; message: string; inviteUrl?: string | null } | { ok: false; error: string }>, after?: () => void) {
    setError(null);
    setNotice(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      setNotice({ message: res.message, inviteUrl: res.inviteUrl });
      after?.();
      router.refresh();
    });
  }

  return (
    <div className="w-full">
      {props.members.length > 0 ? (
        <ul className="flex flex-col gap-0.5 pt-1">
          {props.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
              <span className="text-text">{m.name || m.email}</span>
              {m.name ? <span>{m.email}</span> : null}
              {m.status === "active" ? (
                <span className="text-cobalt">Partner user{m.signedUp ? "" : " · invited"}</span>
              ) : (
                <span className="text-brass">Asked by {m.requestedBy ?? "a teammate"} · waiting for an admin</span>
              )}
              {props.isAdmin && m.status === "requested" ? (
                <>
                  <button
                    type="button"
                    className="text-accent hover:underline"
                    disabled={pending}
                    onClick={() =>
                      props.itarRestricted
                        ? setApproving(approving?.id === m.id ? null : { id: m.id, attest: false })
                        : run(() => decidePartnerUserAction({ opportunityId: props.opportunityId, memberId: m.id, approve: true }))
                    }
                  >
                    Approve
                  </button>
                  <button type="button" className="text-accent hover:underline" disabled={pending} onClick={() => setRejecting(rejecting?.id === m.id ? null : { id: m.id, reason: "" })}>
                    Reject
                  </button>
                </>
              ) : null}
              {props.isAdmin && m.status === "active" ? (
                <button type="button" className="text-accent hover:underline" disabled={pending} onClick={() => run(() => revokePartnerUserAction({ opportunityId: props.opportunityId, memberId: m.id }))}>
                  Remove access
                </button>
              ) : null}
              {approving?.id === m.id ? (
                <div className="mt-1 flex w-full flex-wrap items-center gap-2 border-t border-layer/10 pt-2">
                  <label className="flex flex-1 items-start gap-2 font-body text-[12px] text-text">
                    <input type="checkbox" className="mt-0.5" checked={approving.attest} onChange={(e) => setApproving({ ...approving, attest: e.target.checked })} />
                    <span>{attestLabel}</span>
                  </label>
                  <button
                    type="button"
                    className="aur-btn aur-btn-primary"
                    disabled={pending || !approving.attest}
                    onClick={() => run(() => decidePartnerUserAction({ opportunityId: props.opportunityId, memberId: m.id, approve: true, attestUsPerson: true }), () => setApproving(null))}
                  >
                    Approve
                  </button>
                  <button type="button" className="aur-link" onClick={() => setApproving(null)}>
                    Cancel
                  </button>
                </div>
              ) : null}
              {rejecting?.id === m.id ? (
                <div className="mt-1 flex w-full flex-wrap items-end gap-2 border-t border-layer/10 pt-2">
                  <label className="min-w-[14rem] flex-1">
                    <span className="aur-label">Why (the teammate who asked sees this)</span>
                    <input className="aur-input mt-1" value={rejecting.reason} maxLength={500} onChange={(e) => setRejecting({ ...rejecting, reason: e.target.value })} />
                  </label>
                  <button
                    type="button"
                    className="aur-btn"
                    disabled={pending || !rejecting.reason.trim()}
                    onClick={() => run(() => decidePartnerUserAction({ opportunityId: props.opportunityId, memberId: m.id, approve: false, reason: rejecting.reason }), () => setRejecting(null))}
                  >
                    Reject
                  </button>
                  <button type="button" className="aur-link" onClick={() => setRejecting(null)}>
                    Cancel
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {form ? (
        <div className="mt-1 flex w-full flex-wrap items-end gap-2 border-t border-layer/10 pt-2">
          <label className="min-w-[14rem] flex-1">
            <span className="aur-label">Their email</span>
            <input className="aur-input mt-1" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@partner.com" />
          </label>
          <label className="min-w-[10rem] flex-1">
            <span className="aur-label">Name (optional)</span>
            <input className="aur-input mt-1" value={form.name} maxLength={200} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <button
            type="button"
            className="aur-btn aur-btn-primary"
            disabled={pending || !form.email || (props.isAdmin && props.itarRestricted && !attest)}
            onClick={() =>
              run(
                () => makePartnerUserAction({ opportunityId: props.opportunityId, partnerId: props.partnerId, email: form.email, name: form.name, attestUsPerson: props.isAdmin && attest }),
                () => {
                  setForm(null);
                  setAttest(false);
                },
              )
            }
          >
            {props.isAdmin ? "Make partner user" : "Ask an admin"}
          </button>
          <button type="button" className="aur-link" onClick={() => setForm(null)}>
            Cancel
          </button>
          {props.isAdmin && props.itarRestricted ? (
            <label className="flex w-full items-start gap-2 font-body text-[12px] text-text">
              <input type="checkbox" className="mt-0.5" checked={attest} onChange={(e) => setAttest(e.target.checked)} />
              <span>{attestLabel}</span>
            </label>
          ) : null}
          <p className="w-full font-body text-[12px] text-muted">
            {props.isAdmin
              ? `They sign in to ForgeAXI and see only this opportunity: its title, agency and dates, and ${props.partnerName}'s capability questions. ${props.allowanceLine}`
              : "An admin approves it first; the partner hears nothing until then."}
          </p>
        </div>
      ) : (
        <button
          type="button"
          className="mt-0.5 font-mono text-[10px] uppercase tracking-widest text-accent hover:underline"
          disabled={pending}
          onClick={() => {
            setNotice(null);
            setForm({ email: props.defaultEmail, name: props.defaultName });
          }}
        >
          {props.isAdmin ? "Make partner user" : "Ask for a partner user"}
        </button>
      )}
      {error ? <p className="pt-1 font-body text-[12px] text-red">{error}</p> : null}
      {notice ? (
        <p className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-text">
          {notice.message}
          {notice.inviteUrl ? (
            <button type="button" className="text-accent hover:underline" onClick={() => navigator.clipboard?.writeText(notice.inviteUrl ?? "").catch(() => undefined)}>
              Copy invitation link
            </button>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
