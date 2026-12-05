"use client";

/**
 * BL-ACCESS-REQUEST phase 2b — the Users page's Requests tab
 * (docs/design/BL-ACCESS-REQUEST.md §5.1, §5.2): who asked to join, and
 * Approve (with a role, and the US-person attestation in an ITAR
 * environment) or Reject (with a reason the person reads).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import type { AccessRequestVia, Role } from "@/db/schema";
import { approveAccessRequestAction, rejectAccessRequestAction } from "./access-request-actions";

export type AccessRequestView = {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  note: string;
  via: AccessRequestVia;
  askedAt: string;
  expiresAt: string;
  /** Phase 4: a partner colleague's request. */
  partner: { company: string; opportunity: string; linkBy: string } | null;
};

const REASON_MAX = 500;
const VIA_LABEL: Record<AccessRequestView["via"], string> = { form: "Request access form", signed_in: "Asked while signed in", partner_link: "Partner link" };

export function AccessRequestsPanel({
  requests,
  waiting,
  itarRestricted,
  roles,
}: {
  requests: AccessRequestView[];
  waiting: number;
  itarRestricted: boolean;
  roles: { value: Role; label: string }[];
}) {
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <Panel title="Access requests" eyebrow="People who asked to join">
      <p className="mb-3 text-sm text-muted">
        People whose work email belongs to your company asked for access, and partners&apos; colleagues asked through a partner
        user&apos;s link. Approve with a role (a partner request is always the Partner role, for its opportunity only), or reject with
        a reason. A request expires after 14 days.
      </p>
      {waiting > 0 ? (
        <div className="mb-3 rounded-md border border-brass/40 bg-brass/10 px-3 py-2 font-mono text-[11px] text-brass">
          {waiting} more waiting. At most 30 new requests reach you a day; the rest arrive tomorrow.
        </div>
      ) : null}
      {notice ? (
        <div className="mb-3 rounded-md border border-green/40 bg-green/10 px-3 py-2 font-mono text-[11px] text-green">{notice}</div>
      ) : null}
      {requests.length === 0 ? (
        <div className="font-mono text-[11px] text-muted">No requests waiting.</div>
      ) : (
        <ul className="flex flex-col">
          {requests.map((r) => (
            <RequestRow key={r.id} request={r} itarRestricted={itarRestricted} roles={roles} onDone={setNotice} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RequestRow({
  request: r,
  itarRestricted,
  roles,
  onDone,
}: {
  request: AccessRequestView;
  itarRestricted: boolean;
  roles: { value: Role; label: string }[];
  onDone: (message: string) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "approve" | "reject">("idle");
  const [role, setRole] = useState<Role>("viewer");
  const [attest, setAttest] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setBusy(true);
    setError(null);
    const res = await approveAccessRequestAction({ requestId: r.id, role, attestUsPerson: attest });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const how = res.outcome === "member" ? "They already had a ForgeAXI sign-in and now have access." : "We sent them an invitation.";
    onDone(`Approved ${r.email}. ${how}${res.emailSent ? "" : " The email did not go out; tell them yourself."}`);
    router.refresh();
  }

  async function reject() {
    setBusy(true);
    setError(null);
    const res = await rejectAccessRequestAction({ requestId: r.id, reason });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone(`Rejected ${r.email}. ${res.emailSent ? "We emailed them your reason." : "The email did not go out; tell them yourself."}`);
    router.refresh();
  }

  return (
    <li className="border-t border-layer/10 py-3">
      <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-[1fr_auto_auto]">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-text">
            {r.name}
            {r.jobTitle ? <span className="font-normal text-muted"> · {r.jobTitle}</span> : null}
          </div>
          <div className="truncate font-mono text-[12px] text-text">{r.email}</div>
          {r.partner ? (
            <div className="mt-1 text-sm text-text">
              Partner: {r.partner.company}, for {r.partner.opportunity}, asked via {r.partner.linkBy}&apos;s link
            </div>
          ) : null}
          {r.note ? <p className="mt-1 whitespace-pre-wrap text-sm text-muted">&ldquo;{r.note}&rdquo;</p> : null}
          <div className="mt-1 font-mono text-[10px] uppercase tracking-label text-muted">
            {VIA_LABEL[r.via]} · asked {new Date(r.askedAt).toLocaleDateString()} · expires {new Date(r.expiresAt).toLocaleDateString()}
          </div>
        </div>
        {mode === "idle" ? (
          <>
            <button type="button" className="aur-btn aur-btn-primary" onClick={() => setMode("approve")}>
              Approve
            </button>
            <button type="button" className="aur-btn aur-btn-ghost" onClick={() => setMode("reject")}>
              Reject
            </button>
          </>
        ) : null}
      </div>

      {mode === "approve" ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-layer/10 pt-3">
          {r.partner ? (
            <p className="text-sm text-muted">
              They get the Partner role and see only {r.partner.opportunity}, as {r.partner.company}: its capability questions, the
              documents you share with partners and their own people. A new partner user takes one of your plan&apos;s partner users.
            </p>
          ) : (
            <>
              <label className="aur-label" htmlFor={`role-${r.id}`}>
                Role
              </label>
              <select id={`role-${r.id}`} className="aur-input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {roles.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </>
          )}
          {itarRestricted ? (
            <label className="flex items-start gap-2 rounded-md border border-red/30 bg-red/[0.04] px-3 py-2 font-mono text-[11px] text-text">
              <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-0.5" />
              <span>
                <strong className="text-red">ITAR-restricted workspace.</strong> I confirm this person is a US person (citizen, permanent
                resident, or protected individual under 8 U.S.C. § 1324b(a)(3)) and that this attestation is recorded with my user id and
                the time.
              </span>
            </label>
          ) : null}
          <div className="flex items-center gap-3">
            <button type="button" className="aur-btn aur-btn-primary" onClick={approve} disabled={busy || (itarRestricted && !attest)}>
              {busy ? "…" : "Approve"}
            </button>
            <button type="button" className="aur-link" onClick={() => setMode("idle")} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {mode === "reject" ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-layer/10 pt-3">
          <label className="aur-label" htmlFor={`reason-${r.id}`}>
            Reason (required)
          </label>
          <textarea
            id={`reason-${r.id}`}
            className="aur-input min-h-[72px]"
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="font-mono text-[10px] text-muted">
            {r.name} reads this reason in the email we send. {reason.length}/{REASON_MAX}
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className="aur-btn aur-btn-danger" onClick={reject} disabled={busy || !reason.trim()}>
              {busy ? "…" : "Reject"}
            </button>
            <button type="button" className="aur-link" onClick={() => setMode("idle")} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-2 rounded-md border border-red/40 bg-red/10 px-3 py-2 font-mono text-[11px] text-red">{error}</div>
      ) : null}
    </li>
  );
}
