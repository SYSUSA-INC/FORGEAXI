"use client";

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import type { Role, MembershipStatus } from "@/db/schema";
import type { MembersSummary } from "@/lib/settings-status";
import { InviteLinkNotice } from "@/components/auth/InviteLinkNotice";
import { domainOf, isCrossDomainInvite, type TenantDomains } from "@/lib/email-domain";
import type { InviteResult } from "@/lib/invite-types";
import Link from "next/link";
import { AccessRequestsPanel, type AccessRequestView } from "./AccessRequestsPanel";
import { superadminInviteUserAction } from "@/app/(app)/admin/orgs/[id]/users/actions";
import {
  changeMemberRoleAction,
  createInviteLinkAction,
  inviteUserAction,
  removeMemberAction,
  resendInviteAction,
  revokeInviteAction,
  setMemberStatusAction,
} from "./actions";

export type TenantOption = { id: string; name: string; itarRestricted: boolean };

export type Member = {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  status: MembershipStatus;
  title: string | null;
  joinedAt: string;
  verified: boolean;
  /** BL-AUTH-DOMAIN — email domain neither owned by nor approved for this tenant. */
  externalDomain?: boolean;
};

export type PendingInvite = {
  id: string;
  email: string;
  role: Role;
  title: string | null;
  invitedAt: string;
  /** BL-AUTH-DOMAIN — held until a platform admin approves it; no link exists. */
  awaitingApproval?: boolean;
};

const NO_DOMAINS: TenantDomains = { emailDomains: [], approvedExternalDomains: [] };

const ROLES: { value: Role; label: string; description: string }[] = [
  {
    value: "admin",
    label: "Admin",
    description:
      "Full org control — invite/disable users, edit org profile, manage settings.",
  },
  {
    value: "capture",
    label: "Capture",
    description:
      "Owns opportunity capture, evaluation, and bid/no-bid decisions.",
  },
  {
    value: "proposal",
    label: "Proposal",
    description:
      "Owns proposal lifecycle, sections, color-team reviews, output.",
  },
  {
    value: "author",
    label: "Author",
    description: "Drafts proposal sections; can edit assigned content.",
  },
  {
    value: "reviewer",
    label: "Reviewer",
    description: "Reviews assigned proposals; leaves comments and verdicts.",
  },
  {
    value: "pricing",
    label: "Pricing",
    description: "Owns pricing volumes (Phase 8 deferred — placeholder role today).",
  },
  {
    value: "viewer",
    label: "Viewer",
    description: "Read-only access to opportunities, proposals, and knowledge base.",
  },
];

function roleLabel(r: Role): string {
  if (r === "partner") return "Partner";
  return ROLES.find((x) => x.value === r)?.label ?? r;
}

export function UsersClient({
  currentUserId,
  summary,
  members,
  pendingInvites,
  itarRestricted,
  isSuperadmin = false,
  currentOrganizationId,
  tenants = [],
  tenantDomains = NO_DOMAINS,
  tab = "team",
  accessRequests = [],
  waitingRequests = 0,
}: {
  currentUserId: string;
  summary: MembersSummary;
  members: Member[];
  pendingInvites: PendingInvite[];
  itarRestricted: boolean;
  /** BL-AUTH-INVITE — platform admins choose the tenant explicitly. */
  isSuperadmin?: boolean;
  currentOrganizationId?: string;
  tenants?: TenantOption[];
  /** BL-AUTH-DOMAIN — the current tenant's owned + approved domains. */
  tenantDomains?: TenantDomains;
  /** BL-ACCESS-REQUEST phase 2b — the Requests tab and its rows. */
  tab?: "team" | "requests";
  accessRequests?: AccessRequestView[];
  waitingRequests?: number;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Users & Roles"
        title="Team access"
        subtitle="Invite teammates, assign roles, and manage access for your organization."
      />
      <nav className="mb-4 flex gap-1 border-b border-layer/15" aria-label="Users sections">
        <TabLink href="/users" active={tab === "team"}>
          Team
        </TabLink>
        <TabLink href="/users?tab=requests" active={tab === "requests"}>
          Requests ({accessRequests.length})
        </TabLink>
      </nav>
      {tab === "requests" ? (
        <AccessRequestsPanel requests={accessRequests} waiting={waitingRequests} itarRestricted={itarRestricted} roles={ROLES} />
      ) : (
        <>

      <div className="mb-4">
        <RolesOverviewPanel summary={summary} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <InvitePanel
          className="xl:col-span-1"
          itarRestricted={itarRestricted}
          isSuperadmin={isSuperadmin}
          currentOrganizationId={currentOrganizationId}
          tenants={tenants}
          tenantDomains={tenantDomains}
        />
        <PendingPanel
          className="xl:col-span-2"
          invites={pendingInvites}
        />
      </div>

      <div className="mt-4">
        <MembersPanel members={members} currentUserId={currentUserId} />
      </div>
        </>
      )}
    </>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`-mb-px border-b-2 px-3 py-2 font-mono text-[11px] uppercase tracking-label ${
        active ? "border-cobalt text-text" : "border-transparent text-muted hover:text-text"
      }`}
    >
      {children}
    </Link>
  );
}

function RolesOverviewPanel({ summary }: { summary: MembersSummary }) {
  return (
    <Panel
      title="Team & roles"
      eyebrow={`${summary.total} active member${summary.total === 1 ? "" : "s"}`}
    >
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {ROLES.map((r) => (
          <div
            key={r.value}
            className="aur-card px-3 py-2"
            title={r.description}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {r.label}
            </div>
            <div className="mt-1 font-display text-[20px] font-semibold text-text">
              {String(summary.byRole[r.value] ?? 0)}
            </div>
            <div className="mt-1 line-clamp-2 font-body text-[11px] leading-snug text-muted">
              {r.description}
            </div>
          </div>
        ))}
      </div>

      {summary.recent.length > 0 ? (
        <div className="mt-4 border-t border-layer/5 pt-4">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-label text-subtle">
            Recently joined
          </div>
          <ul className="space-y-1">
            {summary.recent.map((m) => (
              <li
                key={m.userId}
                className="flex items-center justify-between font-body text-[13px]"
              >
                <span>
                  <span className="text-text">{m.name || m.email}</span>
                  {m.name ? (
                    <span className="ml-2 text-muted">{m.email}</span>
                  ) : null}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  {roleLabel(m.role)} ·{" "}
                  {new Date(m.joinedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}

function InvitePanel({
  className,
  itarRestricted,
  isSuperadmin,
  currentOrganizationId,
  tenants,
  tenantDomains,
}: {
  className?: string;
  itarRestricted: boolean;
  isSuperadmin: boolean;
  currentOrganizationId?: string;
  tenants: TenantOption[];
  tenantDomains: TenantDomains;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const [title, setTitle] = useState("");
  // BL-AUTH-INVITE — a platform superadmin is not a member of the tenants
  // they support, so the tenant is a mandatory explicit choice for them.
  // Tenant admins invite into their own tenant only (no selector).
  const [tenantId, setTenantId] = useState<string>(currentOrganizationId ?? "");
  // BL-ITAR-TAG — when the tenant is ITAR-restricted the admin must
  // attest the invitee is a US person. We send the value either way
  // for forensic completeness; the server enforces the requirement.
  const [attestUsPerson, setAttestUsPerson] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; res: Extract<InviteResult, { ok: true }> } | null>(null);

  const selectedTenant = tenants.find((t) => t.id === tenantId);
  const needsAttestation = isSuperadmin ? !!selectedTenant?.itarRestricted : itarRestricted;
  // BL-AUTH-DOMAIN — a tenant admin sees, before sending, whether this
  // address will be held for platform approval. (A superadmin's invite
  // into any tenant is approved by them at creation, so no hint.)
  const typedDomain = domainOf(email);
  const willNeedApproval =
    !isSuperadmin && !!typedDomain && isCrossDomainInvite(email, tenantDomains);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (isSuperadmin && !tenantId) {
      setError("Pick the tenant this person should join.");
      return;
    }
    startTransition(async () => {
      const input = { email, role, title, attestUsPerson };
      const res = isSuperadmin
        ? await superadminInviteUserAction(tenantId, input)
        : await inviteUserAction(input);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResult({ email, res });
      setEmail("");
      setTitle("");
      setRole("viewer");
      setAttestUsPerson(false);
      router.refresh();
    });
  }

  return (
    <Panel
      title="Invite a user"
      eyebrow={isSuperadmin ? "Platform admin · pick the tenant" : "Add team member"}
      className={className}
    >
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        {isSuperadmin ? (
          <div>
            <label className="aur-label">Tenant (required)</label>
            <select
              className="aur-input"
              value={tenantId}
              onChange={(e) => {
                setTenantId(e.target.value);
                setAttestUsPerson(false);
              }}
              required
            >
              <option value="">— choose a tenant —</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.itarRestricted ? " (ITAR-restricted)" : ""}
                  {t.id === currentOrganizationId ? " · current" : ""}
                </option>
              ))}
            </select>
            <div className="mt-1 font-mono text-[10px] text-muted">
              You are a platform admin: the invitee joins the tenant you pick
              here, not the one you are browsing.
            </div>
          </div>
        ) : null}
        <div>
          <label className="aur-label">Email</label>
          <input
            className="aur-input"
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="name@company.com"
          />
          {!isSuperadmin ? (
            <div className="mt-1 font-mono text-[10px] leading-relaxed text-muted">
              {tenantDomains.emailDomains.length > 0 ? (
                <>
                  Workspace domains: {tenantDomains.emailDomains.join(", ")}
                  {tenantDomains.approvedExternalDomains.length > 0
                    ? ` · approved external: ${tenantDomains.approvedExternalDomains.join(", ")}`
                    : ""}
                  . People from other domains can be invited, but the invitation is
                  held until a platform admin approves it.
                </>
              ) : (
                <>
                  No email domains are on file for this workspace, so every
                  invitation is held until a platform admin approves it. Ask the
                  platform admin to set your domains.
                </>
              )}
            </div>
          ) : null}
          {willNeedApproval ? (
            <div className="mt-2 rounded-md border border-gold/40 bg-gold/10 px-3 py-2 font-mono text-[11px] text-gold">
              {typedDomain} is outside this workspace&apos;s domains. Sending will
              request platform-admin approval; the person is not emailed until it
              is granted.
            </div>
          ) : null}
        </div>
        <div>
          <label className="aur-label">Role</label>
          <select
            className="aur-input"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label} — {r.description}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="aur-label">Title (optional)</label>
          <input
            className="aur-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Capture Manager"
          />
        </div>
        {/* BL-ITAR-TAG — admin attestation required for ITAR-restricted orgs */}
        {needsAttestation && (
          <label className="flex items-start gap-2 rounded-md border border-rose/30 bg-rose/[0.04] px-3 py-2 font-mono text-[11px] text-text">
            <input
              type="checkbox"
              checked={attestUsPerson}
              onChange={(e) => setAttestUsPerson(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="text-rose">ITAR-restricted workspace.</strong>{" "}
              I confirm this invitee is a US person (citizen, permanent resident,
              or protected individual under 8 U.S.C. § 1324b(a)(3)) and that
              this attestation is recorded with my user id + timestamp.
            </span>
          </label>
        )}
        {error ? (
          <div className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
            {error}
          </div>
        ) : null}
        {result ? (
          <InviteLinkNotice
            url={result.res.inviteUrl}
            emailSent={result.res.emailSent}
            warning={result.res.warning} domainWarning={result.res.domainWarning}
            sentTo={result.email}
          />
        ) : null}
        <button
          type="submit"
          disabled={pending || !email || (isSuperadmin && !tenantId)}
          className="aur-btn aur-btn-primary.5 text-sm disabled:opacity-60"
        >
          {pending ? "Sending…" : willNeedApproval ? "Request approval" : "Send invitation"}
        </button>
      </form>
    </Panel>
  );
}

function PendingPanel({
  invites,
  className,
}: {
  invites: PendingInvite[];
  className?: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // BL-AUTH-INVITE — the last link produced for an invite (resend or
  // copy), shown under its row so the admin can hand it over manually.
  const [link, setLink] = useState<{ id: string; email: string; res: Extract<InviteResult, { ok: true }> } | null>(null);

  async function onRevoke(id: string) {
    setError(null);
    setLink(null);
    setPendingId(id);
    const res = await revokeInviteAction(id);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onResend(id: string, email: string) {
    setError(null);
    setLink(null);
    setPendingId(id);
    const res = await resendInviteAction(id);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else {
      setLink({ id, email, res });
      router.refresh();
    }
  }

  async function onCopyLink(id: string, email: string) {
    setError(null);
    setLink(null);
    setPendingId(id);
    const res = await createInviteLinkAction(id);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else setLink({ id, email, res });
  }

  return (
    <Panel
      title="Pending invitations"
      eyebrow="Awaiting acceptance"
      className={className}
    >
      {error ? (
        <div className="mb-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {error}
        </div>
      ) : null}
      {invites.length === 0 ? (
        <div className="font-mono text-[11px] text-muted">No pending invites.</div>
      ) : (
        <ul className="flex flex-col">
          {invites.map((i) => (
            <li
              key={i.id}
              className="border-t border-layer/10 py-3"
            >
              <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-[1fr_auto_auto_auto]">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[12px] text-text">
                    {i.email}
                    {i.awaitingApproval ? (
                      <span
                        className="ml-2 rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-gold"
                        title="The invitee is from another email domain. A platform admin must approve this before any link exists."
                      >
                        Awaiting platform approval
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] uppercase tracking-label text-muted">
                    {roleLabel(i.role)} · invited {new Date(i.invitedAt).toLocaleDateString()}
                  </div>
                </div>
                {i.awaitingApproval ? (
                  <span className="font-mono text-[10px] text-muted md:col-span-2">
                    No link until approved · not yet emailed
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      className="aur-btn aur-btn-ghost"
                      onClick={() => onCopyLink(i.id, i.email)}
                      disabled={pendingId === i.id}
                      title="Get a fresh invite link to send by chat or ticket"
                    >
                      Copy link
                    </button>
                    <button
                      type="button"
                      className="aur-btn aur-btn-ghost"
                      onClick={() => onResend(i.id, i.email)}
                      disabled={pendingId === i.id}
                    >
                      {pendingId === i.id ? "…" : "Resend"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="aur-btn aur-btn-danger"
                  onClick={() => onRevoke(i.id)}
                  disabled={pendingId === i.id}
                >
                  Revoke
                </button>
              </div>
              {link && link.id === i.id ? (
                <div className="mt-2">
                  <InviteLinkNotice
                    url={link.res.inviteUrl}
                    emailSent={link.res.emailSent}
                    warning={link.res.warning} domainWarning={link.res.domainWarning}
                    sentTo={link.email}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function MembersPanel({
  members,
  currentUserId,
}: {
  members: Member[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onChangeRole(userId: string, role: Role) {
    setError(null);
    setPendingId(userId);
    const res = await changeMemberRoleAction(userId, role);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onToggleStatus(userId: string, currentStatus: MembershipStatus) {
    setError(null);
    setPendingId(userId);
    const next = currentStatus === "active" ? "disabled" : "active";
    const res = await setMemberStatusAction(userId, next);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onRemove(userId: string, email: string) {
    if (
      !window.confirm(`Remove ${email} from this organization? This cannot be undone.`)
    ) {
      return;
    }
    setError(null);
    setPendingId(userId);
    const res = await removeMemberAction(userId);
    setPendingId(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <Panel title="Members" eyebrow="Current team">
      {error ? (
        <div className="mb-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {error}
        </div>
      ) : null}
      <ul className="flex flex-col">
        {members.map((m) => {
          const isSelf = m.userId === currentUserId;
          const initials =
            (m.name ?? m.email)
              .split(/\s+|@/)
              .filter(Boolean)
              .slice(0, 2)
              .map((x) => x[0]?.toUpperCase() ?? "")
              .join("") || "·";
          return (
            <li
              key={m.userId}
              className="grid grid-cols-1 items-center gap-3 border-t border-layer/10 py-3 md:grid-cols-[auto_1fr_auto_auto_auto_auto]"
            >
              {m.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.image}
                  alt=""
                  className="h-9 w-9 rounded-full"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span
                  className="aur-brand-mark grid h-9 w-9 place-items-center rounded-full font-mono text-[11px] font-medium text-on-action"
                >
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-text">
                  {m.name ?? m.email}
                  {isSelf ? (
                    <span className="ml-2 rounded bg-layer/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-muted">
                      You
                    </span>
                  ) : null}
                  {m.externalDomain ? (
                    <span
                      className="ml-2 rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-gold"
                      title="This member's email domain is neither owned by nor approved for this workspace. Only a platform admin can change the workspace's domains."
                    >
                      External domain
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
                  {m.email}
                  {m.title ? <> · {m.title}</> : null}
                </div>
              </div>
              {m.role === "partner" ? (
                // BL-ACCESS-REQUEST phase 3a — a partner user's access is given per opportunity, on its Partners tab; Remove here takes all of it away.
                <span className="font-mono text-[12px] text-muted md:w-40" title="A partner company's person: sees only the opportunities shared with them.">
                  Partner
                </span>
              ) : (
                <select
                  className="aur-input text-[12px] md:w-40"
                  value={m.role}
                  disabled={isSelf || pendingId === m.userId}
                  onChange={(e) => onChangeRole(m.userId, e.target.value as Role)}
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              )}
              <span
                className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-widest ${
                  m.status === "active"
                    ? "border-emerald/30 bg-emerald/10 text-emerald"
                    : "border-layer/20 bg-layer/[0.03] text-muted"
                }`}
              >
                {m.status}
              </span>
              <button
                type="button"
                className="aur-btn aur-btn-ghost"
                disabled={isSelf || pendingId === m.userId}
                onClick={() => onToggleStatus(m.userId, m.status)}
              >
                {m.status === "active" ? "Disable" : "Enable"}
              </button>
              <button
                type="button"
                className="aur-btn aur-btn-danger"
                disabled={isSelf || pendingId === m.userId}
                onClick={() => onRemove(m.userId, m.email)}
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
