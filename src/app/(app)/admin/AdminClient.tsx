"use client";

import { FormEvent, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { InviteLinkNotice } from "@/components/auth/InviteLinkNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { isPublicEmailDomain } from "@/lib/email-domain";
import { HeldAccessRequestsPanel, type HeldAccessRequestView } from "./HeldAccessRequestsPanel";
import type { InviteResult, ResetLinkResult } from "@/lib/invite-types";
import {
  superadminApproveCrossDomainInviteAction,
  superadminCreateInviteLinkAction,
  superadminDenyCrossDomainInviteAction,
  superadminInviteUserAction,
} from "./orgs/[id]/users/actions";
import {
  createOrganizationAction,
  deleteOrganizationAction,
  deleteUserAction,
  endAllSessionsAction,
  forcePasswordResetAction,
  previewUnverifiedPurgeAction,
  purgeUnverifiedAccountsAction,
  resendOrgAdminInviteAction,
  resetUserMfaAction,
  setOrgDisabledAction,
  setUserDisabledAction,
  setUserSuperadminAction,
} from "./actions";

type PurgePreview = Awaited<ReturnType<typeof previewUnverifiedPurgeAction>>;

const INVITE_ROLES: { value: string; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "capture", label: "Capture lead" },
  { value: "proposal", label: "Proposal manager" },
  { value: "author", label: "Author" },
  { value: "reviewer", label: "Reviewer" },
  { value: "pricing", label: "Pricing" },
  { value: "viewer", label: "Viewer" },
];

type OrgRow = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  disabled: boolean;
  memberCount: number;
  pendingAdminInvites: { id: string; email: string; invitedAt: string }[];
};

type UserRow = {
  id: string;
  name: string | null;
  email: string;
  isSuperadmin: boolean;
  disabled: boolean;
  verified: boolean;
  /** BL-STAB-8a — has at least one second factor. */
  mfaEnrolled: boolean;
  createdAt: string;
  memberships: {
    organizationId: string;
    organizationName: string;
    role: string;
    status: string;
    /** BL-AUTH-ABUSE — nobody else belongs to this workspace. */
    sole: boolean;
  }[];
};

type UserFilter = "all" | "unverified" | "disabled" | "no-org";

type Stats = {
  orgCount: number;
  userCount: number;
  activeOrgs: number;
  activeUsers: number;
  pendingAdminInvites: number;
  pendingApprovals: number;
  /** BL-AUTH-ABUSE Slice 2b — Request-a-trial submissions waiting for a decision. */
  pendingTrialRequests: number;
};

/** BL-AUTH-DOMAIN — one cross-domain invite waiting for the platform stamp. */
export type ApprovalRow = {
  inviteId: string;
  email: string;
  domain: string | null;
  role: string;
  title: string | null;
  invitedAt: string;
  invitedByEmail: string | null;
  organizationId: string;
  organizationName: string;
  homeOrganizationId: string | null;
  homeOrganizationName: string | null;
};

type Tab = "overview" | "organizations" | "users";

export function AdminClient({
  currentUserId,
  orgs,
  users,
  approvals = [],
  heldRequests = [],
  stats,
  initialTab = "overview",
}: {
  currentUserId: string;
  orgs: OrgRow[];
  users: UserRow[];
  approvals?: ApprovalRow[];
  /** BL-ACCESS-REQUEST phase 2b part 2 — access requests held for a domain two environments list. */
  heldRequests?: HeldAccessRequestView[];
  stats: Stats;
  /** BL-NAV-WORKSPACES — `/admin?tab=<overview|organizations|users>` opens that tab. */
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // Menu ↔ tabs stay in step: a sidebar link changes the URL and the page
  // re-renders with the tab it names (picked up here); a tab click writes
  // the same URL back so the sidebar highlights it; a bare /admin is
  // normalised to its first tab so the menu has something to highlight.
  const router = useRouter();
  const searchParams = useSearchParams();
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    if (!searchParams.get("tab")) router.replace(`/admin?tab=${initialTab}`, { scroll: false });
  }, [searchParams, router, initialTab]);
  function openTab(key: Tab) {
    setTab(key);
    router.replace(`/admin?tab=${key}`, { scroll: false });
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "organizations", label: "Organizations" },
    { key: "users", label: "Platform users" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Platform admin"
        title="SuperAdmin portal"
        subtitle="Onboard organizations, manage platform users, and control access globally."
        actions={
          <>
            <Link
              href="/admin/migrations"
              className="aur-btn aur-btn-ghost"
              title="Apply pending DB migrations"
            >
              Migrations →
            </Link>
            <Link
              href="/admin/trial-requests"
              className="aur-btn aur-btn-ghost"
              title="Request-a-trial submissions waiting for a decision"
            >
              Trial requests{stats.pendingTrialRequests > 0 ? ` (${stats.pendingTrialRequests})` : ""} →
            </Link>
            <Link
              href="/admin/source-requests"
              className="aur-btn aur-btn-ghost"
            >
              Source requests →
            </Link>
            <Link
              href="/admin/sba-8a"
              className="aur-btn aur-btn-ghost"
              title="Import the SBA 8(a) participant registry"
            >
              SBA 8(a) →
            </Link>
            <Link
              href="/admin/tiers"
              className="aur-btn aur-btn-ghost"
              title="View subscription tier definitions and per-tier tenant counts"
            >
              Tiers →
            </Link>
            <Link
              href="/admin/promo-codes"
              className="aur-btn aur-btn-ghost"
              title="Manage promotional discount codes"
            >
              Promo codes →
            </Link>
            <Link
              href="/admin/errors"
              className="aur-btn aur-btn-ghost"
              title="In-app production error log — uncaught exceptions deduped by fingerprint"
            >
              Errors →
            </Link>
            <Link
              href="/admin/jobs"
              className="aur-btn aur-btn-ghost"
              title="Durable background jobs — parses and harvests, with stuck-row recovery"
            >
              Jobs →
            </Link>
            <Link
              href="/platform/audit-log"
              className="aur-btn aur-btn-ghost"
              title="Cross-tenant audit log — every recorded action across every org"
            >
              Audit log →
            </Link>
          </>
        }
        meta={[
          { label: "Organizations", value: String(stats.orgCount) },
          { label: "Active orgs", value: String(stats.activeOrgs), accent: "emerald" },
          { label: "Users", value: String(stats.userCount) },
          {
            label: "Pending admin invites",
            value: String(stats.pendingAdminInvites),
            accent: stats.pendingAdminInvites > 0 ? "gold" : undefined,
          },
          {
            label: "Cross-domain approvals",
            value: String(stats.pendingApprovals),
            accent: stats.pendingApprovals > 0 ? "gold" : undefined,
          },
          {
            label: "Trial requests",
            value: String(stats.pendingTrialRequests),
            accent: stats.pendingTrialRequests > 0 ? "gold" : undefined,
          },
        ]}
      />

      <nav className="mb-6 flex flex-wrap gap-1 border-b border-layer/10">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => openTab(t.key)}
            className="aur-tab"
            aria-pressed={tab === t.key}
          >
            <span aria-hidden className="aur-diamond" />{t.label}
          </button>
        ))}
      </nav>

      {tab === "overview" && <OverviewTab stats={stats} />}
      {tab === "organizations" && (
        <OrganizationsTab orgs={orgs} approvals={approvals} heldRequests={heldRequests} currentUserId={currentUserId} />
      )}
      {tab === "users" && <UsersTab users={users} currentUserId={currentUserId} />}
    </>
  );
}

function OverviewTab({ stats }: { stats: Stats }) {
  return (
    <Panel title="Platform overview">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatTile label="Organizations" value={stats.orgCount} />
        <StatTile label="Active orgs" value={stats.activeOrgs} />
        <StatTile label="Users" value={stats.userCount} />
        <StatTile label="Active users" value={stats.activeUsers} />
      </div>
    </Panel>
  );
}

function StatTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="aur-card px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-label text-muted">
        {label}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums tracking-tight text-text">
        {value}
      </div>
    </div>
  );
}

function OrganizationsTab({
  orgs,
  approvals,
  heldRequests,
  currentUserId,
}: {
  orgs: OrgRow[];
  approvals: ApprovalRow[];
  heldRequests: HeldAccessRequestView[];
  currentUserId: string;
}) {
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!f) return orgs;
    return orgs.filter(
      (o) =>
        o.name.toLowerCase().includes(f) ||
        o.slug.toLowerCase().includes(f) ||
        o.pendingAdminInvites.some((i) => i.email.toLowerCase().includes(f)),
    );
  }, [orgs, filter]);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="xl:col-span-3">
        <CrossDomainApprovalsPanel approvals={approvals} />
      </div>
      {heldRequests.length > 0 ? (
        <div className="xl:col-span-3">
          <HeldAccessRequestsPanel requests={heldRequests} />
        </div>
      ) : null}
      <div className="flex flex-col gap-4 xl:col-span-1">
        <InviteUserPanel orgs={orgs} />
        <CreateOrgPanel />
      </div>
      <div className="xl:col-span-2">
        <Panel
          title="All organizations"
          eyebrow={`${filtered.length} of ${orgs.length}`}
          actions={
            <input
              className="aur-input w-56 text-[12px]"
              placeholder="Search name or slug…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          }
        >
          {filtered.length === 0 ? (
            <div className="font-mono text-[11px] text-muted">
              No organizations match.
            </div>
          ) : (
            <ul className="flex flex-col">
              {filtered.map((org) => (
                <OrgRowItem
                  key={org.id}
                  org={org}
                  currentUserId={currentUserId}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

/**
 * BL-AUTH-DOMAIN — the platform admin's approval queue. By default a
 * person may only join the tenant that owns their email domain; a tenant
 * admin who invites someone from another domain only creates a request.
 * Nothing reaches the invitee until a platform admin approves it here.
 * "Approve and allow domain" also adds the domain to the tenant's
 * approved external domains so later invites from it go straight out.
 */
function CrossDomainApprovalsPanel({ approvals }: { approvals: ApprovalRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    inviteId: string;
    email: string;
    tenantName: string;
    res: Extract<InviteResult, { ok: true }>;
  } | null>(null);

  async function approve(a: ApprovalRow, allowDomain: boolean) {
    if (
      allowDomain &&
      !window.confirm(
        `Approve ${a.email} AND allow every future invite from ${a.domain} into ${a.organizationName} without approval?`,
      )
    ) {
      return;
    }
    setError(null);
    setDone(null);
    setBusyId(a.inviteId);
    const res = await superadminApproveCrossDomainInviteAction(a.organizationId, a.inviteId, {
      allowDomain,
    });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDone({ inviteId: a.inviteId, email: a.email, tenantName: a.organizationName, res });
    router.refresh();
  }

  async function deny(a: ApprovalRow) {
    if (!window.confirm(`Deny ${a.email} joining ${a.organizationName}? The invitation is revoked.`)) {
      return;
    }
    setError(null);
    setDone(null);
    setBusyId(a.inviteId);
    const res = await superadminDenyCrossDomainInviteAction(a.organizationId, a.inviteId);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <Panel
      title="Cross-domain approvals"
      eyebrow={
        approvals.length === 0
          ? "Nothing waiting"
          : `${approvals.length} request${approvals.length === 1 ? "" : "s"} waiting for you`
      }
    >
      <p className="mb-3 font-body text-[12px] leading-relaxed text-muted">
        By default people may only join the tenant that owns their email domain.
        These invitations were requested by tenant admins for people from other
        domains; the invitee has not been contacted. Approving sends the
        invitation. Denying revokes it.
      </p>
      {error ? (
        <div className="mb-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {error}
        </div>
      ) : null}
      {done ? (
        <div className="mb-3">
          <InviteLinkNotice
            url={done.res.inviteUrl}
            emailSent={done.res.emailSent}
            warning={done.res.warning} domainWarning={done.res.domainWarning}
            sentTo={`${done.email} (${done.tenantName})`}
          />
        </div>
      ) : null}
      {approvals.length === 0 ? (
        <div className="font-mono text-[11px] text-muted">
          No cross-domain invitations are waiting. Tenant domains are set on each
          tenant&apos;s detail page.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {approvals.map((a) => {
            const canAllowDomain = !!a.domain && !isPublicEmailDomain(a.domain);
            return (
              <li
                key={a.inviteId}
                className="rounded-lg border border-gold/30 bg-gold/5 p-3"
              >
                <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-[1fr_auto_auto_auto]">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12px] text-text">
                      {a.email} <span className="text-muted">→</span>{" "}
                      <Link
                        href={`/admin/orgs/${a.organizationId}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {a.organizationName}
                      </Link>{" "}
                      <span className="text-muted">as {a.role}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted">
                      {a.homeOrganizationName
                        ? `${a.domain} belongs to ${a.homeOrganizationName}`
                        : `${a.domain ?? "domain"} is not owned by any tenant`}
                      {" · "}requested by {a.invitedByEmail ?? "a tenant admin"} on{" "}
                      {new Date(a.invitedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="aur-btn aur-btn-primary"
                    disabled={busyId === a.inviteId}
                    onClick={() => approve(a, false)}
                    title="Approve this one person; the invitation is sent now"
                  >
                    {busyId === a.inviteId ? "…" : "Approve"}
                  </button>
                  <button
                    type="button"
                    className="aur-btn aur-btn-ghost"
                    disabled={busyId === a.inviteId || !canAllowDomain}
                    onClick={() => approve(a, true)}
                    title={
                      canAllowDomain
                        ? `Approve and add ${a.domain} to the tenant's approved external domains`
                        : "Public mailbox providers cannot be approved as a domain"
                    }
                  >
                    Approve + allow domain
                  </button>
                  <button
                    type="button"
                    className="aur-btn aur-btn-danger"
                    disabled={busyId === a.inviteId}
                    onClick={() => deny(a)}
                  >
                    Deny
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/**
 * BL-AUTH-INVITE — platform admins invite into any tenant from here. The
 * tenant is a mandatory choice: a superadmin is not a member of the
 * tenants they support, so the session cannot supply it. Tenant admins
 * never see this panel; their /users page invites into their own tenant.
 */
function InviteUserPanel({ orgs }: { orgs: OrgRow[] }) {
  const router = useRouter();
  const [tenantId, setTenantId] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [title, setTitle] = useState("");
  const [attestUsPerson, setAttestUsPerson] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    email: string;
    tenantName: string;
    res: Extract<InviteResult, { ok: true }>;
  } | null>(null);

  const activeOrgs = orgs.filter((o) => !o.disabled);
  const tenantName = activeOrgs.find((o) => o.id === tenantId)?.name ?? "";

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!tenantId) {
      setError("Pick the tenant this person should join.");
      return;
    }
    startTransition(async () => {
      const res = await superadminInviteUserAction(tenantId, {
        email,
        role,
        title,
        attestUsPerson,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResult({ email, tenantName, res });
      setEmail("");
      setTitle("");
      setRole("viewer");
      setAttestUsPerson(false);
      router.refresh();
    });
  }

  return (
    <Panel title="Invite a user to a tenant" eyebrow="Platform admin · tenant is required">
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <div>
          <label className="aur-label">Tenant (required)</label>
          <select
            className="aur-input"
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            required
          >
            <option value="">— choose a tenant —</option>
            {activeOrgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.memberCount} {o.memberCount === 1 ? "member" : "members"}
              </option>
            ))}
          </select>
        </div>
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
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="aur-label">Role</label>
            <select className="aur-input" value={role} onChange={(e) => setRole(e.target.value)}>
              {INVITE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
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
        </div>
        <label className="flex items-start gap-2 border-t border-layer/10 py-2 font-mono text-[11px] text-muted">
          <input
            type="checkbox"
            checked={attestUsPerson}
            onChange={(e) => setAttestUsPerson(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            I confirm this invitee is a US person. Required when the tenant is
            ITAR-restricted; recorded with your user id and timestamp.
          </span>
        </label>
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
            sentTo={`${result.email} (${result.tenantName})`}
          />
        ) : null}
        <button
          type="submit"
          disabled={pending || !email || !tenantId}
          className="aur-btn aur-btn-primary.5 text-sm disabled:opacity-60"
        >
          {pending ? "Sending…" : "Send invitation"}
        </button>
      </form>
    </Panel>
  );
}

function CreateOrgPanel({ className }: { className?: string }) {
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminTitle, setAdminTitle] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    email: string;
    res: Extract<InviteResult, { ok: true }>;
  } | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await createOrganizationAction({
        orgName,
        adminEmail,
        adminTitle,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess({ email: adminEmail, res });
      setOrgName("");
      setAdminEmail("");
      setAdminTitle("");
      router.refresh();
    });
  }

  return (
    <Panel
      title="Onboard a new organization"
      eyebrow="Create + invite admin"
      className={className}
    >
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <div>
          <label className="aur-label">Organization name</label>
          <input
            className="aur-input"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            required
            placeholder="Acme Federal Services"
          />
        </div>
        <div>
          <label className="aur-label">Initial admin email</label>
          <input
            className="aur-input"
            type="email"
            inputMode="email"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            required
            placeholder="admin@company.com"
          />
        </div>
        <div>
          <label className="aur-label">Admin title (optional)</label>
          <input
            className="aur-input"
            value={adminTitle}
            onChange={(e) => setAdminTitle(e.target.value)}
            placeholder="Managing Director"
          />
        </div>
        {error ? (
          <div className="rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
            {error}
          </div>
        ) : null}
        {success ? (
          <InviteLinkNotice
            url={success.res.inviteUrl}
            emailSent={success.res.emailSent}
            warning={success.res.warning} domainWarning={success.res.domainWarning}
            sentTo={success.email}
          />
        ) : null}
        <button
          type="submit"
          disabled={pending || !orgName || !adminEmail}
          className="aur-btn aur-btn-primary.5 text-sm disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create organization"}
        </button>
      </form>
    </Panel>
  );
}

function OrgRowItem({
  org,
  currentUserId,
}: {
  org: OrgRow;
  currentUserId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<{
    email: string;
    res: Extract<InviteResult, { ok: true }>;
  } | null>(null);

  async function toggleDisabled() {
    setBusy(true);
    setErr(null);
    const res = await setOrgDisabledAction(org.id, !org.disabled);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  async function resendAdminInvite(id: string, email: string) {
    setBusy(true);
    setErr(null);
    setInviteLink(null);
    const res = await resendOrgAdminInviteAction(id);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else {
      setInviteLink({ email, res });
      router.refresh();
    }
  }

  async function copyAdminInviteLink(id: string, email: string) {
    setBusy(true);
    setErr(null);
    setInviteLink(null);
    const res = await superadminCreateInviteLinkAction(org.id, id);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else setInviteLink({ email, res });
  }

  async function deleteOrg() {
    if (
      !window.confirm(
        `Permanently delete "${org.name}"? All members will lose access immediately. This cannot be undone.`,
      )
    )
      return;
    setBusy(true);
    setErr(null);
    const res = await deleteOrganizationAction(org.id);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  void currentUserId;

  return (
    <li className="border-t border-layer/10 py-3">
      <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-[1fr_auto_auto_auto_auto]">
        <div className="min-w-0">
          <div className="truncate font-display text-[13px] font-semibold text-text">
            {org.name}
            {org.disabled ? (
              <span className="ml-2 rounded bg-rose/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-rose">
                Disabled
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-label text-muted">
            {org.slug} · {org.memberCount}{" "}
            {org.memberCount === 1 ? "member" : "members"} · created{" "}
            {new Date(org.createdAt).toLocaleDateString()}
          </div>
        </div>
        <Link
          href={`/admin/orgs/${org.id}`}
          className="aur-btn aur-btn-ghost"
          title="View per-tenant detail + storage + activity"
        >
          Details →
        </Link>
        <button
          type="button"
          className="aur-btn aur-btn-ghost"
          disabled={busy}
          onClick={toggleDisabled}
        >
          {org.disabled ? "Enable" : "Disable"}
        </button>
        <button
          type="button"
          className="aur-btn aur-btn-danger"
          disabled={busy}
          onClick={deleteOrg}
        >
          Delete
        </button>
      </div>

      {org.pendingAdminInvites.length > 0 ? (
        <div className="mt-3 rounded-md border border-gold/30 bg-gold/5 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-label text-gold">
            Pending admin invitation
          </div>
          <ul className="mt-1 flex flex-col gap-1">
            {org.pendingAdminInvites.map((i) => (
              <li
                key={i.id}
                className="flex items-center justify-between gap-2 font-mono text-[11px]"
              >
                <span>
                  {i.email} · invited{" "}
                  {new Date(i.invitedAt).toLocaleDateString()}
                </span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    className="aur-btn aur-btn-ghost"
                    disabled={busy}
                    onClick={() => copyAdminInviteLink(i.id, i.email)}
                    title="Get a fresh invite link to send by chat or ticket"
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    className="aur-btn aur-btn-ghost"
                    disabled={busy}
                    onClick={() => resendAdminInvite(i.id, i.email)}
                  >
                    Resend
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {inviteLink ? (
            <div className="mt-2">
              <InviteLinkNotice
                url={inviteLink.res.inviteUrl}
                emailSent={inviteLink.res.emailSent}
                warning={inviteLink.res.warning} domainWarning={inviteLink.res.domainWarning}
                sentTo={inviteLink.email}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {err ? (
        <div className="mt-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {err}
        </div>
      ) : null}
    </li>
  );
}

function UsersTab({
  users,
  currentUserId,
}: {
  users: UserRow[];
  currentUserId: string;
}) {
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState<UserFilter>("all");

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return users.filter((u) => {
      if (status === "unverified" && u.verified) return false;
      if (status === "disabled" && !u.disabled) return false;
      if (status === "no-org" && u.memberships.length > 0) return false;
      if (!f) return true;
      return (
        (u.name ?? "").toLowerCase().includes(f) ||
        u.email.toLowerCase().includes(f) ||
        u.memberships.some((m) => m.organizationName.toLowerCase().includes(f))
      );
    });
  }, [users, filter, status]);

  return (
    <>
    {/* BL-STAB-8a-4 — the platform epoch: every session ends at once */}
    <EndAllSessionsPanel />
    {/* BL-AUTH-ABUSE Slice 1 — bulk clean-up of unverified sign-ups */}
    <UnverifiedPurgePanel />
    <Panel
      title="All platform users"
      eyebrow={`${filtered.length} of ${users.length}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="aur-input w-40 text-[12px]"
            value={status}
            onChange={(e) => setStatus(e.target.value as UserFilter)}
            aria-label="Show"
          >
            <option value="all">Everyone</option>
            <option value="unverified">Unverified</option>
            <option value="disabled">Disabled</option>
            <option value="no-org">No workspace</option>
          </select>
          <input
            className="aur-input w-56 text-[12px]"
            placeholder="Search name, email, or org…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      }
    >
      {filtered.length === 0 ? (
        <div className="font-mono text-[11px] text-muted">No users match.</div>
      ) : (
        <ul className="flex flex-col">
          {filtered.map((u) => (
            <UserRowItem key={u.id} u={u} currentUserId={currentUserId} />
          ))}
        </ul>
      )}
    </Panel>
    </>
  );
}

/**
 * BL-AUTH-ABUSE Slice 1 — remove unverified sign-ups in bulk: accounts
 * that never verified their email, older than N days, alone in every
 * workspace they hold. Preview first; the delete takes only what the
 * preview listed and is still eligible.
 */
function UnverifiedPurgePanel() {
  const router = useRouter();
  const [days, setDays] = useState("7");
  const [preview, setPreview] = useState<PurgePreview | null>(null);
  const [previewDays, setPreviewDays] = useState(7);
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  function runPreview() {
    setNote(null);
    const n = Math.round(Number(days));
    const d = Number.isFinite(n) && n >= 1 && n <= 365 ? n : 7;
    startTransition(async () => {
      const res = await previewUnverifiedPurgeAction(d);
      setPreview(res);
      setPreviewDays(d);
    });
  }

  function runPurge() {
    if (!preview || preview.candidates.length === 0) return;
    const n = preview.candidates.length;
    const w = preview.candidates.reduce((s, c) => s + c.workspaces.length, 0);
    if (!window.confirm(`Permanently delete ${n} unverified account${n === 1 ? "" : "s"}${w > 0 ? ` and ${w} workspace${w === 1 ? "" : "s"} only they belong to` : ""}? This cannot be undone.`)) return;
    startTransition(async () => {
      const res = await purgeUnverifiedAccountsAction({ olderThanDays: previewDays, userIds: preview.candidates.map((c) => c.id) });
      setPreview(null);
      setNote(
        `Deleted ${res.deleted} account${res.deleted === 1 ? "" : "s"} and ${res.workspacesDeleted} workspace${res.workspacesDeleted === 1 ? "" : "s"}.${res.skipped > 0 ? ` ${res.skipped} skipped — verified or joined someone since the preview.` : ""}`,
      );
      router.refresh();
    });
  }

  const shown = preview?.candidates.slice(0, 50) ?? [];

  return (
    <Panel title="Clean up unverified sign-ups" eyebrow="Bot and spam accounts" className="mb-4">
      <p className="font-body text-[12px] leading-relaxed text-muted">
        Removes accounts that never verified their email, are older than the number of days below, and are alone in every workspace they hold (the one sign-up created for them). Anyone sharing a workspace with another person is left alone. Preview first — nothing is deleted until you confirm.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label className="aur-label">Unverified for at least (days)</label>
          <input className="aur-input w-28" type="number" min={1} max={365} step={1} value={days} onChange={(e) => setDays(e.target.value)} disabled={pending} />
        </div>
        <button type="button" onClick={runPreview} disabled={pending} className="aur-btn aur-btn-ghost">
          {pending && !preview ? "Looking…" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="mt-3 border-t border-layer/10 py-3">
          {preview.candidates.length === 0 ? (
            <div className="font-mono text-[11px] text-muted">
              Nothing to clean up for that age.{preview.sharedWorkspace > 0 ? ` ${preview.sharedWorkspace} unverified account(s) share a workspace with someone and were left out.` : ""}
            </div>
          ) : (
            <>
              <div className="font-mono text-[11px] text-text">
                {preview.candidates.length} account{preview.candidates.length === 1 ? "" : "s"} would be deleted, with{" "}
                {preview.candidates.reduce((s, c) => s + c.workspaces.length, 0)} workspace(s) only they belong to.
                {preview.sharedWorkspace > 0 ? ` ${preview.sharedWorkspace} sharing a workspace left out.` : ""}
              </div>
              <ul className="mt-2 max-h-64 overflow-y-auto font-mono text-[11px] text-muted">
                {shown.map((c) => (
                  <li key={c.id} className="truncate py-0.5">
                    <span className="text-text">{c.email}</span>
                    {c.name ? ` · ${c.name}` : ""} · signed up {new Date(c.createdAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                    {c.workspaces.length > 0 ? ` · ${c.workspaces.map((w) => w.name).join(", ")}` : " · no workspace"}
                  </li>
                ))}
                {preview.candidates.length > shown.length ? <li className="py-0.5">…and {preview.candidates.length - shown.length} more</li> : null}
              </ul>
              <button type="button" onClick={runPurge} disabled={pending} className="aur-btn aur-btn-danger mt-3">
                {pending ? "Deleting…" : `Delete ${preview.candidates.length} account${preview.candidates.length === 1 ? "" : "s"}`}
              </button>
            </>
          )}
        </div>
      ) : null}
      {note ? <div className="mt-3 rounded-md border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[11px] text-emerald">{note}</div> : null}
    </Panel>
  );
}

/** BL-STAB-8a-4 — raise the platform epoch: everyone, you included, signs in again within a minute. */
function EndAllSessionsPanel() {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  function run() {
    setErr(null);
    startTransition(async () => {
      const res = await endAllSessionsAction(reason);
      if (!res.ok) return setErr(res.error);
      setNote(`Done: epoch ${res.epoch}. Every session ends at its next request, yours within a minute.`);
      setOpen(false);
      setReason("");
    });
  }

  return (
    <Panel
      title="Sessions"
      eyebrow="Platform-wide"
      actions={
        !open ? (
          <button type="button" className="aur-btn aur-btn-danger" onClick={() => { setOpen(true); setNote(null); setErr(null); }}>
            End every session…
          </button>
        ) : null
      }
    >
      <p className="font-body text-[13px] leading-[1.5] text-muted">
        Ends every open session on the platform at once, yours included: everyone signs in again (with their second step) within a minute. Nobody&apos;s factors or passwords change. This is the release step of two-step sign-in, and the lever for a suspected token leak.
      </p>
      {open ? (
        <div className="mt-3 rounded-md border border-rose/40 bg-rose/10 px-3 py-2">
          <label className="block">
            <span className="aur-label">Reason (written to the audit log)</span>
            <input className="aur-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Two-step sign-in release, 2026-11-02" maxLength={500} disabled={pending} />
          </label>
          <div className="mt-2 flex gap-2">
            <button type="button" className="aur-btn aur-btn-danger" disabled={pending || reason.trim().length < 10} onClick={run}>
              {pending ? "Ending…" : "End every session now"}
            </button>
            <button type="button" className="aur-link" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {err ? <div className="mt-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">{err}</div> : null}
      {note ? <div className="mt-2 rounded-md border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[11px] text-emerald">{note}</div> : null}
    </Panel>
  );
}

function UserRowItem({
  u,
  currentUserId,
}: {
  u: UserRow;
  currentUserId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [reset, setReset] = useState<Extract<ResetLinkResult, { ok: true }> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteSole, setDeleteSole] = useState(true);
  const [confirmMfa, setConfirmMfa] = useState(false);
  const [mfaReason, setMfaReason] = useState("");

  const isSelf = u.id === currentUserId;
  const soleWorkspaces = u.memberships.filter((m) => m.sole);

  async function deleteAccount() {
    setBusy(true);
    setErr(null);
    setNote(null);
    const res = await deleteUserAction(u.id, { deleteSoleWorkspaces: deleteSole });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setConfirmDelete(false);
    router.refresh();
  }

  async function toggleDisabled() {
    setBusy(true);
    setErr(null);
    setNote(null);
    const res = await setUserDisabledAction(u.id, !u.disabled);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  async function toggleSuperadmin() {
    if (
      !u.isSuperadmin &&
      !window.confirm(
        `Grant ${u.email} full platform superadmin access? This is equivalent to your own access.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setErr(null);
    setNote(null);
    const res = await setUserSuperadminAction(u.id, !u.isSuperadmin);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  async function forceReset() {
    setBusy(true);
    setErr(null);
    setNote(null);
    setReset(null);
    const res = await forcePasswordResetAction(u.id);
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else setReset(res);
  }

  // BL-STAB-8a-4 — the two-step reset, with its reason.
  async function resetMfa() {
    setBusy(true);
    setErr(null);
    setNote(null);
    const res = await resetUserMfaAction(u.id, mfaReason);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setConfirmMfa(false);
    setMfaReason("");
    setNote(res.warning ?? `Two-step sign-in reset (${res.factors} factor${res.factors === 1 ? "" : "s"} removed), every session ended, ${u.email} emailed with the reason.`);
    router.refresh();
  }

  return (
    <li className="border-t border-layer/10 py-3">
      <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-[1fr_auto_auto_auto_auto_auto_auto]">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-text">
            {u.name ?? u.email}
            {isSelf ? (
              <span className="ml-2 rounded bg-layer/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-muted">
                You
              </span>
            ) : null}
            {u.isSuperadmin ? (
              <span className="ml-2 rounded bg-teal/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-teal">
                Superadmin
              </span>
            ) : null}
            {u.disabled ? (
              <span className="ml-2 rounded bg-rose/20 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-rose">
                Disabled
              </span>
            ) : null}
            {!u.verified ? (
              <span className="ml-2 rounded bg-layer/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-muted">
                Unverified
              </span>
            ) : null}
            {u.mfaEnrolled ? (
              <span className="ml-2 rounded bg-cobalt/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-cobalt">
                2-step
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-muted">
            {u.email} ·{" "}
            {u.memberships.length === 0
              ? "No org"
              : u.memberships
                  .map((m) => `${m.organizationName} (${m.role})`)
                  .join(", ")}
          </div>
        </div>
        <button
          type="button"
          className="aur-btn aur-btn-ghost"
          disabled={busy}
          onClick={forceReset}
        >
          Reset password
        </button>
        <button
          type="button"
          className="aur-btn aur-btn-ghost"
          disabled={busy || isSelf || !u.mfaEnrolled}
          title={isSelf ? "Reset your own from Settings → My sign-in." : !u.mfaEnrolled ? "No second factor to reset." : "Remove their factors and recovery codes; they enrol again at the next sign-in"}
          onClick={() => {
            setErr(null);
            setNote(null);
            setConfirmMfa((v) => !v);
          }}
        >
          Reset MFA…
        </button>
        <button
          type="button"
          className="aur-btn aur-btn-ghost"
          disabled={busy || isSelf}
          onClick={toggleSuperadmin}
        >
          {u.isSuperadmin ? "Revoke superadmin" : "Make superadmin"}
        </button>
        <button
          type="button"
          className="aur-btn aur-btn-danger"
          disabled={busy || isSelf}
          onClick={toggleDisabled}
        >
          {u.disabled ? "Enable" : "Disable"}
        </button>
        <button
          type="button"
          className="aur-btn aur-btn-danger"
          disabled={busy || isSelf || u.isSuperadmin}
          title={isSelf ? "You cannot delete your own account." : u.isSuperadmin ? "Revoke superadmin first." : "Delete this account permanently"}
          onClick={() => {
            setErr(null);
            setNote(null);
            setConfirmDelete((v) => !v);
          }}
        >
          Delete…
        </button>
      </div>
      {/* BL-STAB-8a-4 — the two-step reset asks for its reason */}
      {confirmMfa ? (
        <div className="mt-2 rounded-md border border-brass/40 bg-brass/10 px-3 py-2 font-mono text-[11px] text-text">
          <div>
            Reset two-step sign-in for <span className="font-semibold">{u.email}</span>? Their authenticator apps, passkeys and recovery codes are removed and every open session ends. Their password stays. They set it up again at the next sign-in. The reason is emailed to them and recorded in the audit log.
          </div>
          <label className="mt-2 block">
            <span className="aur-label">Reason</span>
            <input className="aur-input" value={mfaReason} onChange={(e) => setMfaReason(e.target.value)} placeholder="e.g. Lost phone, identity confirmed by phone call with their manager" maxLength={500} disabled={busy} />
          </label>
          <div className="mt-2 flex gap-2">
            <button type="button" className="aur-btn aur-btn-danger" disabled={busy || mfaReason.trim().length < 10} onClick={resetMfa}>
              {busy ? "Resetting…" : "Reset two-step sign-in"}
            </button>
            <button type="button" className="aur-link" disabled={busy} onClick={() => setConfirmMfa(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {/* BL-AUTH-ABUSE Slice 1 — delete with the consequences spelled out */}
      {confirmDelete ? (
        <div className="mt-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-text">
          <div>
            Delete <span className="font-semibold">{u.email}</span> permanently? Their memberships, sessions and per-user settings are removed;
            content they wrote stays, without their name. Recorded in the audit log. This cannot be undone.
          </div>
          {soleWorkspaces.length > 0 ? (
            <label className="mt-2 flex items-start gap-2">
              <input type="checkbox" checked={deleteSole} onChange={(e) => setDeleteSole(e.target.checked)} disabled={busy} />
              <span>
                Also delete the workspace{soleWorkspaces.length === 1 ? "" : "s"} only they belong to:{" "}
                {soleWorkspaces.map((m) => m.organizationName).join(", ")}
              </span>
            </label>
          ) : null}
          <div className="mt-2 flex gap-2">
            <button type="button" className="aur-btn aur-btn-danger" disabled={busy} onClick={deleteAccount}>
              {busy ? "Deleting…" : "Delete permanently"}
            </button>
            <button type="button" className="aur-link" disabled={busy} onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {err ? (
        <div className="mt-2 rounded-md border border-rose/40 bg-rose/10 px-3 py-2 font-mono text-[11px] text-rose">
          {err}
        </div>
      ) : null}
      {note ? (
        <div className="mt-2 rounded-md border border-emerald/40 bg-emerald/10 px-3 py-2 font-mono text-[11px] text-emerald">
          {note}
        </div>
      ) : null}
      {reset ? (
        <div className="mt-2">
          <InviteLinkNotice
            kind="reset"
            url={reset.resetUrl}
            emailSent={reset.emailSent}
            warning={reset.warning}
            sentTo={u.email}
          />
        </div>
      ) : null}
    </li>
  );
}
