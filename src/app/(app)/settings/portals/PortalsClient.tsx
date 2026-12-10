"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AiJobStatus } from "@/components/ai-jobs/AiJobStatus";
import { useAiJob } from "@/components/ai-jobs/useAiJob";
import { Panel } from "@/components/ui/Panel";
import type { AiJobView } from "@/lib/ai-jobs-policy";
import { PORTAL_KINDS, PORTAL_KIND_LABELS, PORTAL_STATUS_LABELS, type PortalStatus, type PortalView } from "@/lib/portals-logic";
import { requestAnswer } from "@/lib/plain-request";
import { uploadFile } from "@/lib/upload-client";
import {
  filePortalPermissionAction,
  removePortalAction,
  setPortalCredentialAction,
  setPortalListUrlAction,
  setPortalPausedAction,
  startPortalSignInAction,
  updatePortalAction,
} from "./actions";

type Result = { ok: true; message: string } | { ok: false; error: string };
type Notice = { tone: "ok" | "err"; text: string } | null;

const STATUS_TONE: Record<PortalStatus, string> = {
  ready: "border-green/30 bg-green/10 text-green",
  waiting_code: "border-brass/30 bg-brass/10 text-brass",
  needs_attention: "border-brass/30 bg-brass/10 text-brass",
  manual: "border-layer/15 bg-layer/5 text-muted",
  paused: "border-layer/15 bg-layer/5 text-muted",
  refused: "border-red/30 bg-red/10 text-red",
};

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

/** The last sign-in in a few words (part 2a). */
const SIGN_IN_WORDS: Record<string, string> = {
  signed_in: "signed in",
  failed: "refused",
  code_asked: "asked for a code",
  captcha: "showed a “not a robot” check",
  no_form: "no sign-in form found",
  timeout: "no answer in 3 minutes",
  error: "could not run",
};

/** A person may try a sign-in on these (a failed or Manual portal included: a person deciding, not a retry). */
const CAN_SIGN_IN: PortalStatus[] = ["ready", "needs_attention", "manual"];

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — the list of portals and, for company
 * admins, adding one (with the confirmation), Edit, Change password,
 * Pause / Resume, Check again and Remove. A password is typed, sent once
 * and cleared from the form; it is never shown again.
 */
export function PortalsClient({
  portals,
  jobs,
  canEdit,
  isImpersonating,
  allowance,
  keyringReady,
  sentence,
}: {
  portals: PortalView[];
  jobs: Record<string, AiJobView>;
  canEdit: boolean;
  isImpersonating: boolean;
  allowance: { used: number; limit: number; open: boolean; message: string };
  keyringReady: boolean;
  sentence: string;
}) {
  return (
    <>
      <Panel title="Your portals" eyebrow={allowance.message} accent="cobalt" className="mb-4">
        {portals.length === 0 ? (
          <p className="font-body text-[13px] text-muted">No portals yet.{canEdit ? " Add one below." : " A company admin adds them."}</p>
        ) : (
          <ul className="divide-y divide-layer/10">
            {portals.map((p) => (
              <PortalRow key={p.id} portal={p} canEdit={canEdit} job={jobs[p.id] ?? null} />
            ))}
          </ul>
        )}
        {!canEdit ? (
          <p className="mt-3 font-body text-[12px] text-muted">{isImpersonating ? "Read-only while impersonating." : "Company admins manage portals and their sign-ins."}</p>
        ) : null}
      </Panel>
      {canEdit ? <AddPortal open={allowance.open} limitMessage={allowance.message} keyringReady={keyringReady} sentence={sentence} /> : null}
      <Panel title="How portals are read" accent="cobalt">
        <ul className="list-disc space-y-1 pl-5 font-body text-[12px] leading-relaxed text-muted">
          <li>The username and password are stored encrypted, used only to sign in to that portal, and never shown again, to anyone, including ForgeAXI&apos;s team.</li>
          <li>A site whose public pages forbid automated reading is saved as Refused and is not read.</li>
          <li>A failed sign-in stops the portal: ForgeAXI never tries a password twice. A &ldquo;not a robot&rdquo; check is never bypassed.</li>
          <li>Test sign-in signs in once on a fresh browser and signs out. Read now and Test sign-in together run at most 4 times a day a portal. The portal&apos;s cookies are kept, encrypted, so it does not ask to recognise the device each time.</li>
          <li>Each Ready portal is read once a night after the Scout, and on Read now. The first read looks for the page that lists the open opportunities (with the AI) and keeps it; if it cannot tell, the portal asks you to paste that page&apos;s address once. What it reads lands in Scout as finds, skipping any already found from SAM.gov, a bid email or another portal.</li>
          <li>Reading a list uses the company&apos;s AI requests (Portal reading): one to find the list the first time, then about one for each long list.</li>
        </ul>
      </Panel>
    </>
  );
}

function PortalRow({ portal, canEdit, job: initialJob }: { portal: PortalView; canEdit: boolean; job: AiJobView | null }) {
  const router = useRouter();
  const signIn = useAiJob({ kind: "portal_read", resourceId: portal.id, initial: initialJob });
  const signingIn = signIn.starting || signIn.open;
  const [mode, setMode] = useState<"view" | "edit" | "password" | "list">("view");
  const [listUrl, setListUrl] = useState(portal.listUrl ?? "");
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, start] = useTransition();
  const [name, setName] = useState(portal.name);
  const [kind, setKind] = useState(portal.kind);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  // Part 3b: the portal's page waits 10 minutes for a one-time code.
  const waitsUntil = portal.status === "waiting_code" && portal.codeExpiresAt ? new Date(portal.codeExpiresAt) : null;
  const waitingForCode = waitsUntil !== null && waitsUntil.getTime() > Date.now();

  function upload(file: File) {
    run(async () => {
      try {
        const up = await uploadFile(file, { purpose: "document" });
        if (!up.ok) return { ok: false, error: up.error };
        return await filePortalPermissionAction({ portalId: portal.id, uploadId: up.uploadId });
      } finally {
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  }

  function run(work: () => Promise<Result>, after?: () => void) {
    setNotice(null);
    start(async () => {
      let res: Result;
      try {
        res = await work();
      } catch {
        res = { ok: false, error: "ForgeAXI didn't answer. Check your connection and try again." };
      }
      setPassword("");
      if (res.ok) {
        setNotice({ tone: "ok", text: res.message });
        after?.();
        router.refresh();
      } else setNotice({ tone: "err", text: res.error });
    });
  }

  const read = portal.lastReadAt ? `Last read ${day(portal.lastReadAt)}, ${portal.lastReadFinds ?? 0} new in Scout` : "Not read yet";

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-body text-[14px] font-semibold text-text">{portal.name}</p>
          <p className="truncate font-mono text-[11px] text-muted">
            {PORTAL_KIND_LABELS[portal.kind]} · {portal.signInUrl}
          </p>
          <p className="font-mono text-[11px] text-subtle">
            {read}
            {portal.usernameHint ? ` · Signs in as ${portal.usernameHint}` : ""}
            {portal.credentialSetAt ? ` · Password saved ${day(portal.credentialSetAt)}` : ""}
            {portal.lastSignInAt ? ` · Last sign-in ${day(portal.lastSignInAt)}: ${SIGN_IN_WORDS[portal.lastSignInOutcome ?? ""] ?? "unknown"}` : ""}
          </p>
        </div>
        <span className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest ${STATUS_TONE[portal.status]}`}>{PORTAL_STATUS_LABELS[portal.status]}</span>
      </div>
      {portal.statusDetail ? <p className="mt-1 font-body text-[12px] text-text">{portal.statusDetail}</p> : null}
      {canEdit && waitingForCode && waitsUntil ? (
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => requestAnswer<Result>(`/api/settings/portals/${portal.id}/code`, { code }), () => setCode(""));
          }}
        >
          <input
            className="aur-input w-40 font-mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Sign-in code"
            aria-label={`Sign-in code for ${portal.name}`}
            autoComplete="one-time-code"
            maxLength={20}
            disabled={pending}
          />
          <button type="submit" className="aur-btn aur-btn-primary" disabled={pending || code.trim().length < 4}>
            {pending ? "Typing the code…" : "Enter code"}
          </button>
          <span className="font-mono text-[11px] text-subtle" suppressHydrationWarning>
            The portal&apos;s page waits until {waitsUntil.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. The code is never kept.
          </span>
        </form>
      ) : null}
      {canEdit && portal.status === "waiting_code" && !waitingForCode ? (
        <p className="mt-1 font-body text-[12px] text-muted">The 10 minutes to type the code are over. The portal waits for its next read.</p>
      ) : null}
      {portal.listUrl ? (
        <p className="mt-1 truncate font-body text-[12px] text-muted">
          List: <span className="font-mono text-[11px]">{portal.listUrl}</span> ({portal.listUrlSource === "admin" ? "set by an admin" : "found by ForgeAXI"})
        </p>
      ) : null}
      {portal.robotsDetail && portal.status !== "refused" ? <p className="mt-1 font-body text-[12px] text-muted">{portal.robotsDetail}</p> : null}
      {portal.permissionFileName ? (
        <p className="mt-1 font-body text-[12px] text-muted">
          Written permission on file: {portal.permissionFileName}
          {portal.permissionUploadedAt ? `, filed ${day(portal.permissionUploadedAt)}` : ""}
        </p>
      ) : null}

      {canEdit && mode === "view" ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setMode("edit")}>
            Edit
          </button>
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setMode("password")}>
            Change password
          </button>
          <button
            type="button"
            className="aur-btn aur-btn-ghost"
            disabled={pending}
            onClick={() => run(() => setPortalPausedAction({ portalId: portal.id, paused: portal.status !== "paused" }))}
          >
            {portal.status === "paused" ? "Resume" : "Pause"}
          </button>
          <button
            type="button"
            className="aur-btn aur-btn-ghost"
            disabled={pending}
            onClick={() => run(() => requestAnswer<Result>(`/api/settings/portals/${portal.id}/robots`, {}))}
          >
            Check again
          </button>
          {CAN_SIGN_IN.includes(portal.status) ? (
            <>
              <button type="button" className="aur-btn aur-btn-primary" disabled={pending || signingIn} onClick={() => signIn.start(() => startPortalSignInAction({ portalId: portal.id, read: true }))}>
                {signingIn ? "Working…" : "Read now"}
              </button>
              <button type="button" className="aur-btn aur-btn-ghost" disabled={pending || signingIn} onClick={() => signIn.start(() => startPortalSignInAction({ portalId: portal.id }))}>
                Test sign-in
              </button>
            </>
          ) : null}
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setMode("list")}>
            Set list address
          </button>
          {portal.status === "refused" || portal.permissionFileName ? (
            <>
              <input ref={fileRef} type="file" className="hidden" aria-label="Written permission" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => fileRef.current?.click()}>
                {portal.permissionFileName ? "Replace written permission" : "Upload written permission"}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="aur-btn aur-btn-ghost text-red"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Remove ${portal.name}? Its username and password are deleted at once and it will not be read again.`)) return;
              run(() => removePortalAction({ portalId: portal.id }));
            }}
          >
            Remove
          </button>
        </div>
      ) : null}
      {canEdit ? (
        <div className="mt-1">
          <AiJobStatus job={signIn.job} error={signIn.error} align="left" />
        </div>
      ) : null}

      {canEdit && mode === "list" ? (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setPortalListUrlAction({ portalId: portal.id, listUrl }), () => setMode("view"));
          }}
        >
          <input
            className="aur-input"
            type="url"
            value={listUrl}
            onChange={(e) => setListUrl(e.target.value)}
            placeholder="https://… the page that lists the open opportunities"
            aria-label="List address"
            disabled={pending}
          />
          <button type="submit" className="aur-btn aur-btn-primary" disabled={pending}>
            Save
          </button>
          <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setMode("view")}>
            Cancel
          </button>
        </form>
      ) : null}
      {canEdit && mode === "edit" ? (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updatePortalAction({ portalId: portal.id, name, kind }), () => setMode("view"));
          }}
        >
          <input className="aur-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Name" disabled={pending} />
          <select className="aur-input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Kind" disabled={pending}>
            {PORTAL_KINDS.map((k) => (
              <option key={k} value={k}>
                {PORTAL_KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="submit" className="aur-btn aur-btn-primary" disabled={pending}>
              Save
            </button>
            <button type="button" className="aur-btn aur-btn-ghost" disabled={pending} onClick={() => setMode("view")}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {canEdit && mode === "password" ? (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => setPortalCredentialAction({ portalId: portal.id, username, password }),
              () => {
                setUsername("");
                setMode("view");
              },
            );
          }}
        >
          <input className="aur-input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" aria-label="Username" autoComplete="off" disabled={pending} />
          <input className="aur-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" aria-label="New password" autoComplete="new-password" disabled={pending} />
          <div className="flex gap-2">
            <button type="submit" className="aur-btn aur-btn-primary" disabled={pending}>
              Save
            </button>
            <button
              type="button"
              className="aur-btn aur-btn-ghost"
              disabled={pending}
              onClick={() => {
                setUsername("");
                setPassword("");
                setMode("view");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {notice ? <p className={`mt-2 font-body text-[12px] ${notice.tone === "ok" ? "text-green" : "text-red"}`}>{notice.text}</p> : null}
    </li>
  );
}

function AddPortal({ open, limitMessage, keyringReady, sentence }: { open: boolean; limitMessage: string; keyringReady: boolean; sentence: string }) {
  const router = useRouter();
  const [signInUrl, setSignInUrl] = useState("");
  const [kind, setKind] = useState<(typeof PORTAL_KINDS)[number]>("state");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, start] = useTransition();

  if (!open || !keyringReady) {
    return (
      <Panel title="Add a portal" accent="cobalt" className="mb-4">
        <p className="font-body text-[13px] text-muted">
          {!keyringReady ? "Portal passwords can't be saved on this server yet. ForgeAXI's team has been told." : limitMessage}
        </p>
      </Panel>
    );
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    start(async () => {
      const res = await requestAnswer<Result>("/api/settings/portals", { signInUrl, kind, name, username, password, confirmed });
      setPassword("");
      if (res.ok) {
        setNotice({ tone: "ok", text: res.message });
        setSignInUrl("");
        setName("");
        setUsername("");
        setConfirmed(false);
        router.refresh();
      } else setNotice({ tone: "err", text: res.error });
    });
  }

  return (
    <Panel title="Add a portal" eyebrow="Company admins" accent="cobalt" className="mb-4">
      <form className="grid gap-3" autoComplete="off" onSubmit={save}>
        <div>
          <label className="aur-label" htmlFor="portal-url">
            Sign-in address
          </label>
          <input
            id="portal-url"
            className="aur-input"
            value={signInUrl}
            onChange={(e) => setSignInUrl(e.target.value)}
            placeholder="https://portal.example.gov/login"
            maxLength={500}
            disabled={pending}
          />
          <p className="mt-1 font-body text-[11px] text-muted">The page where you type the username and password. ForgeAXI reads the site&apos;s robots.txt when you save, to see whether it allows automated reading.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="aur-label" htmlFor="portal-kind">
              Kind
            </label>
            <select id="portal-kind" className="aur-input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} disabled={pending}>
              {PORTAL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {PORTAL_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="aur-label" htmlFor="portal-name">
              Name
            </label>
            <input id="portal-name" className="aur-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Its site name if left empty" maxLength={80} disabled={pending} />
          </div>
          <div>
            <label className="aur-label" htmlFor="portal-user">
              Username
            </label>
            <input id="portal-user" className="aur-input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" disabled={pending} />
          </div>
          <div>
            <label className="aur-label" htmlFor="portal-pass">
              Password
            </label>
            <input id="portal-pass" className="aur-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" disabled={pending} />
          </div>
        </div>
        <label className="flex items-start gap-2 font-body text-[13px] leading-[1.5] text-text">
          <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={pending} />
          <span>{sentence}</span>
        </label>
        <p className="font-body text-[11px] text-muted">Your name, the date and this sentence are recorded in the audit log when you save.</p>
        <div>
          <button type="submit" className="aur-btn aur-btn-primary" disabled={pending || !confirmed}>
            {pending ? "Saving…" : "Save portal"}
          </button>
        </div>
        {notice ? <p className={`font-body text-[12px] ${notice.tone === "ok" ? "text-green" : "text-red"}`}>{notice.text}</p> : null}
      </form>
    </Panel>
  );
}
