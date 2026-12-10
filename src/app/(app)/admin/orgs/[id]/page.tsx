import { and, count, eq, gte, sql, sum } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { db } from "@/db";
import {
  auditLogs,
  knowledgeArtifacts,
  memberships,
  notificationRules,
  opportunities,
  organizations,
  proposals,
  users,
} from "@/db/schema";
import { requireSuperadmin } from "@/lib/auth-helpers";
import { recordRead } from "@/lib/audit-log";
import { tenantAllowsEmail } from "@/lib/email-domain";
import { listPendingApprovals } from "@/lib/invite-approval";
import { getStorageBytesUsed, getCurrentTier } from "@/lib/subscription-gates";
import { listActiveTiersAction, listOrgAdminsAction } from "./actions";
import { TierAssignmentForm } from "./TierAssignmentForm";
import { TransferOwnershipForm } from "./TransferOwnershipForm";
import { EnterpriseInvoiceForm } from "./EnterpriseInvoiceForm";
import { StartImpersonationForm } from "./StartImpersonationForm";
import { IsolationCheckPanel } from "./IsolationCheckPanel";
import { ItarRestrictedToggle } from "./ItarRestrictedToggle";
import { TenantDomainsEditor } from "./TenantDomainsEditor";
import { TenantAddonsSection } from "./TenantAddonsSection";
import { TenantApiTokensSection } from "./TenantApiTokensSection";
import { TrialControls } from "./TrialControls";
import { SearchCreditsControl } from "./SearchCreditsControl";
import { PartnerAllowanceControl } from "./PartnerAllowanceControl";
import { partnerUsersUsed } from "@/lib/partner-users";
import { listPortals } from "@/lib/portals";
import { PORTAL_KIND_LABELS, PORTAL_STATUS_LABELS } from "@/lib/portals-logic";
import { getSearchCreditBalance } from "@/lib/search-credits";

export const dynamic = "force-dynamic";

/**
 * BL-15 Phase A — per-tenant detail page.
 *
 * Superadmin-only drill-down with metrics for one organization:
 * member count, opportunities, proposals, knowledge artifacts +
 * storage usage, notification rules, audit-log activity over the last
 * 30 days. Reading this page is a sensitive cross-tenant operation,
 * so we `recordRead` an audit row into the target tenant's log every
 * time it loads.
 *
 * Lifecycle controls (provision / suspend / restore / delete) already
 * live on the `/admin` list. Phase B will add transfer-ownership,
 * assume-identity, and data export here.
 */
export default async function TenantDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const actor = await requireSuperadmin();

  const [org] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      website: organizations.website,
      contactName: organizations.contactName,
      contactEmail: organizations.email,
      phone: organizations.phone,
      createdAt: organizations.createdAt,
      disabledAt: organizations.disabledAt,
      primaryAdminUserId: organizations.primaryAdminUserId,
      itarRestricted: organizations.itarRestricted,
      emailDomains: organizations.emailDomains,
      approvedExternalDomains: organizations.approvedExternalDomains,
    })
    .from(organizations)
    .where(eq(organizations.id, params.id))
    .limit(1);

  if (!org) notFound();

  // BL-AUTH-DOMAIN — members whose domain the tenant neither owns nor
  // has approved (joined before the rule, or approved one invite at a
  // time). Shown so the platform admin can decide whether to allow the
  // domain or remove the membership. Nothing is changed automatically.
  const tenantDomains = {
    emailDomains: org.emailDomains,
    approvedExternalDomains: org.approvedExternalDomains,
  };
  const [memberEmails, pendingApprovals] = await Promise.all([
    db
      .select({ email: users.email, role: memberships.role, status: memberships.status })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organizationId, org.id)),
    listPendingApprovals({ organizationId: org.id }),
  ]);
  const externalMembers = memberEmails.filter((m) => !tenantAllowsEmail(m.email, tenantDomains));

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // Run the metric queries in parallel — every one is scoped by
  // organization_id, so they're independent of each other.
  const [
    memberCountRow,
    opportunityCountRow,
    proposalCountRow,
    artifactRow,
    notificationRuleCountRow,
    auditLogCountRow,
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(memberships)
      .where(
        and(
          eq(memberships.organizationId, org.id),
          eq(memberships.status, "active"),
        ),
      ),
    db
      .select({ n: count() })
      .from(opportunities)
      .where(eq(opportunities.organizationId, org.id)),
    db
      .select({ n: count() })
      .from(proposals)
      .where(eq(proposals.organizationId, org.id)),
    db
      .select({
        n: count(),
        bytes: sum(knowledgeArtifacts.fileSize),
      })
      .from(knowledgeArtifacts)
      .where(eq(knowledgeArtifacts.organizationId, org.id)),
    db
      .select({ n: count() })
      .from(notificationRules)
      .where(eq(notificationRules.organizationId, org.id)),
    db
      .select({ n: count() })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.organizationId, org.id),
          gte(auditLogs.createdAt, thirtyDaysAgo),
        ),
      ),
  ]);

  const memberCount = Number(memberCountRow[0]?.n ?? 0);
  const opportunityCount = Number(opportunityCountRow[0]?.n ?? 0);
  const proposalCount = Number(proposalCountRow[0]?.n ?? 0);
  const artifactCount = Number(artifactRow[0]?.n ?? 0);
  const artifactBytes = Number(artifactRow[0]?.bytes ?? 0);
  // BL-STAB-2e — the meter the plan's storage limit is checked against.
  const storageBytes = await getStorageBytesUsed(org.id);
  const notificationRuleCount = Number(notificationRuleCountRow[0]?.n ?? 0);
  const auditLogLast30d = Number(auditLogCountRow[0]?.n ?? 0);

  // BL-16 Phase B-1 — resolve current tier (joins
  // tenant_subscription × subscription_tier and applies any
  // custom_overrides). Returns null if the org has no subscription
  // row, which shouldn't happen post-backfill but we surface as
  // "No tier" to make the gap visible.
  //
  // BL-16 Phase C-2 — also load the list of active tiers for the
  // assignment dropdown. BL-TIER-ASSIGN — always: a tenant with no
  // subscription row is exactly the one that needs the dropdown.
  const [searchCreditBalance, currentTier, activeTiers, partnerUsed, portals] = await Promise.all([
    getSearchCreditBalance(org.id).catch(() => 0),
    getCurrentTier(org.id),
    listActiveTiersAction(),
    partnerUsersUsed(org.id),
    // BL-SCOUT-PORTAL-LOGIN part 1b — the portals and their health; never a username or password.
    listPortals(org.id, { admin: false }).catch(() => []),
  ]);

  // BL-15 Phase B-2 — load active admins for the transfer-ownership
  // dropdown + the primary admin's identity for the Identity panel.
  const orgAdmins = await listOrgAdminsAction(org.id);
  const primaryAdmin = org.primaryAdminUserId
    ? orgAdmins.find((a) => a.userId === org.primaryAdminUserId) ?? null
    : null;

  // Top recent admins by activity — gives a quick sense of who's
  // actually operating the tenant. Limited to 5 to keep the page small.
  const topActors = await db
    .select({
      actorEmail: auditLogs.actorEmailSnapshot,
      n: count(),
    })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.organizationId, org.id),
        gte(auditLogs.createdAt, thirtyDaysAgo),
        sql`${auditLogs.actorEmailSnapshot} <> ''`,
      ),
    )
    .groupBy(auditLogs.actorEmailSnapshot)
    .orderBy(sql`count(*) desc`)
    .limit(5);

  await recordRead({
    organizationId: org.id,
    actor: { userId: actor.id, email: actor.email },
    action: "tenant.view_summary",
    resourceType: "organization",
    resourceId: org.id,
    metadata: {
      memberCount,
      opportunityCount,
      proposalCount,
      artifactCount,
      auditLogLast30d,
    },
  });

  return (
    <>
      <PageHeader
        eyebrow={`Tenant detail · ${org.slug}`}
        title={org.name}
        subtitle={
          org.disabledAt
            ? "This tenant is currently disabled. Existing sessions still resolve, but new sign-ins are blocked."
            : "Read-only operational summary. Lifecycle controls (suspend / restore / delete) remain on the SuperAdmin portal."
        }
        actions={
          <>
            <Link
              href={`/admin/orgs/${org.id}/users`}
              className="aur-btn aur-btn-ghost"
              title="Manage tenant users on behalf of platform support (promote, demote, disable, remove, invite resend/revoke)"
            >
              Users →
            </Link>
            <Link
              href={`/admin/orgs/${org.id}/activity`}
              className="aur-btn aur-btn-ghost"
              title="Recent activity + health indicators for this tenant"
            >
              Activity →
            </Link>
            <a
              href={`/api/admin/orgs/${org.id}/export`}
              className="aur-btn aur-btn-ghost"
              title="Download a JSON bundle of this tenant's metadata + records (no large blobs). Audited."
            >
              Export data ↓
            </a>
            <StartImpersonationForm
              organizationId={org.id}
              organizationName={org.name}
              disabled={!!org.disabledAt}
            />
            <Link href="/admin" className="aur-link">
              ← All organizations
            </Link>
          </>
        }
        meta={[
          {
            label: "Members",
            value: String(memberCount),
            accent: "emerald",
          },
          {
            label: "Opportunities",
            value: String(opportunityCount),
          },
          {
            label: "Proposals",
            value: String(proposalCount),
          },
          {
            label: "Audit rows (30d)",
            value: String(auditLogLast30d),
            accent: auditLogLast30d > 0 ? "violet" : undefined,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Identity">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 font-mono text-[12px]">
            <Field label="Org ID" value={org.id} />
            <Field label="Slug" value={org.slug} />
            <Field
              label="Status"
              value={org.disabledAt ? "Disabled" : "Active"}
              accent={org.disabledAt ? "rose" : "emerald"}
            />
            <Field
              label="Created"
              value={new Date(org.createdAt).toLocaleString()}
            />
            {org.disabledAt ? (
              <Field
                label="Disabled at"
                value={new Date(org.disabledAt).toLocaleString()}
                accent="rose"
              />
            ) : null}
            <Field label="Website" value={org.website || "—"} />
            <Field label="Contact" value={org.contactName || "—"} />
            <Field label="Email" value={org.contactEmail || "—"} />
            <Field label="Phone" value={org.phone || "—"} />
            <Field
              label="Primary admin"
              value={
                primaryAdmin
                  ? `${primaryAdmin.name ?? primaryAdmin.email}`
                  : org.primaryAdminUserId
                    ? "Set but not in active admins"
                    : "Unset"
              }
              accent={primaryAdmin ? "emerald" : "rose"}
            />
          </dl>
          <TransferOwnershipForm
            organizationId={org.id}
            currentPrimaryUserId={org.primaryAdminUserId}
            admins={orgAdmins}
          />
        </Panel>

        <Panel title="Subscription tier">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 font-mono text-[12px]">
            <Field
              label="Current tier"
              value={currentTier ? currentTier.tierName : "No tier"}
              accent={currentTier ? "emerald" : "rose"}
            />
            <Field
              label="Status"
              value={currentTier?.status ?? "—"}
              accent={
                currentTier?.status === "active"
                  ? "emerald"
                  : currentTier?.status === "past_due"
                    ? "rose"
                    : undefined
              }
            />
            <Field
              label="Slug"
              value={currentTier?.tierSlug ?? "—"}
            />
            {currentTier ? (
              <>
                <Field
                  label="AI requests/mo"
                  value={
                    currentTier.effectiveQuotas.aiRequestsPerMonth === 0
                      ? "Unlimited"
                      : String(currentTier.effectiveQuotas.aiRequestsPerMonth)
                  }
                />
                <Field
                  label="Seats"
                  value={
                    currentTier.effectiveQuotas.seatsIncluded === 0
                      ? "Unlimited"
                      : String(currentTier.effectiveQuotas.seatsIncluded)
                  }
                />
                <Field
                  label="Has overrides"
                  value={
                    Object.keys(currentTier.overrides.featureFlags ?? {})
                      .length > 0 ||
                    Object.keys(currentTier.overrides.quotas ?? {}).length > 0
                      ? "Yes (per-tenant)"
                      : "No"
                  }
                />
              </>
            ) : null}
          </dl>
          <p className="mt-3 font-body text-[13px] leading-[1.5] leading-relaxed text-muted">
            Tier defaults set in <code>subscription_tier</code>; any
            per-tenant changes live in <code>tenant_subscription.custom_overrides</code>.
            Effective values shown above apply both layers.
          </p>
          {/* BL-AUTH-ABUSE Slice 2a — start / extend / convert a trial */}
          <TrialControls
            organizationId={org.id}
            state={
              !currentTier || currentTier.trial.kind === "none"
                ? { kind: "none" }
                : currentTier.trial.kind === "expired"
                  ? { kind: "expired", endedAt: currentTier.trial.endedAt.toISOString() }
                  : { kind: "active", endsAt: currentTier.trial.endsAt?.toISOString() ?? null, daysLeft: currentTier.trial.daysLeft }
            }
          />
          {/* BL-NAV-LIFECYCLE 5b-2a — the prepaid web-search pack balance and its correction */}
          <SearchCreditsControl organizationId={org.id} balance={searchCreditBalance} />
          {/* BL-ACCESS-REQUEST phase 3a — the customer's partner-user allowance */}
          {currentTier ? (
            <PartnerAllowanceControl
              organizationId={org.id}
              planValue={currentTier.quotas.partnerUsersIncluded ?? 0}
              overrideValue={typeof currentTier.overrides.quotas?.partnerUsersIncluded === "number" ? currentTier.overrides.quotas.partnerUsersIncluded : null}
              used={partnerUsed}
            />
          ) : null}
          {activeTiers.length > 0 ? (
            <TierAssignmentForm
              organizationId={org.id}
              currentTierId={currentTier?.tierId ?? null}
              currentTierName={currentTier?.tierName ?? null}
              tiers={activeTiers}
            />
          ) : (
            <p className="mt-3 font-body text-[13px] leading-[1.5] text-muted">
              No active tiers exist. Create or re-activate one in /admin/tiers first.
            </p>
          )}
          {/* BL-17 Slice 5 — enterprise wire-invoice flow. Superadmin-only
              path for sales-led deals where the customer pays by wire
              against a hosted invoice, not by card via self-serve
              Checkout. */}
          <EnterpriseInvoiceForm
            organizationId={org.id}
            organizationName={org.name}
            defaultBillingEmail={primaryAdmin?.email ?? ""}
            tiers={activeTiers.map((t) => ({
              slug: t.slug,
              name: t.name,
              hasMonthlyPrice: !!t.stripePriceIdMonthly,
              hasYearlyPrice: !!t.stripePriceIdYearly,
            }))}
          />
        </Panel>

        {/* BL-PACKAGES add-ons Slice 1 — grants on top of the tier */}
        <TenantAddonsSection organizationId={org.id} currentTier={currentTier} />

        {/* BL-16 API Slice 2a — the tenant's API tokens, revocable here */}
        <TenantApiTokensSection organizationId={org.id} />

        <Panel title="Storage & config">
          <dl className="grid grid-cols-[180px_1fr] gap-y-2 font-mono text-[12px]">
            <Field
              label="Knowledge artifacts"
              value={`${artifactCount} files · ${formatBytes(artifactBytes)}`}
            />
            <Field
              label="Storage used"
              value={formatBytes(storageBytes)}
              accent={storageBytes > 0 ? "violet" : undefined}
            />
            <Field
              label="Notification rules"
              value={String(notificationRuleCount)}
            />
          </dl>
          <p className="mt-3 font-body text-[13px] leading-[1.5] leading-relaxed text-muted">
            Storage used is what the plan&apos;s storage limit is checked
            against: knowledge files, solicitation and companion-document
            files, Word templates and uploads in progress. Other AI-call costs
            surface in the platform audit log (BL-18) and aren&apos;t
            aggregated here yet.
          </p>
        </Panel>

        <Panel title="Procurement portals">
          <p className="mb-2 font-mono text-[11px] text-muted">
            {portals.length} of {currentTier?.effectiveQuotas.portalsIncluded ?? 0} included (plan and add-ons). Usernames and passwords are never shown here.
          </p>
          {portals.length === 0 ? (
            <div className="font-mono text-[11px] text-muted">No portals.</div>
          ) : (
            <ul className="space-y-1 font-mono text-[12px]">
              {portals.map((p) => (
                <li key={p.id} className="flex flex-wrap justify-between gap-2">
                  <span className="text-text">
                    {p.name} <span className="text-muted">· {PORTAL_KIND_LABELS[p.kind]} · {p.host}</span>
                  </span>
                  <span className={p.status === "ready" ? "text-green" : p.status === "refused" ? "text-red" : p.status === "paused" || p.status === "manual" ? "text-muted" : "text-brass"}>
                    {PORTAL_STATUS_LABELS[p.status]}
                    {p.lastReadAt ? ` · read ${p.lastReadAt.slice(0, 10)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Most active operators (last 30d)" className="lg:col-span-2">
          {topActors.length === 0 ? (
            <div className="font-mono text-[11px] text-muted">
              No audit activity in the last 30 days.
            </div>
          ) : (
            <ul className="flex flex-col">
              {topActors.map((a) => (
                <li
                  key={a.actorEmail}
                  className="flex items-center justify-between border-t border-layer/10 py-2 font-mono text-[12px]"
                >
                  <span className="truncate text-text">{a.actorEmail}</span>
                  <span className="tabular-nums text-muted">
                    {Number(a.n)} actions
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 font-mono text-[10px] text-muted">
            <Link
              href={`/platform/audit-log?tenant=${org.id}`}
              className="underline-offset-2 hover:underline"
            >
              View full audit log for this tenant →
            </Link>
          </div>
        </Panel>

        {/* BL-15 Phase B-3c — runtime cross-tenant isolation probe */}
        <Panel title="Isolation status">
          <IsolationCheckPanel organizationId={org.id} />
        </Panel>

        {/* BL-ITAR-TAG — ITAR-restricted flag (gates new invites) */}
        <Panel title="Compliance">
          <ItarRestrictedToggle
            organizationId={org.id}
            initialValue={org.itarRestricted}
          />
        </Panel>

        {/* BL-AUTH-DOMAIN — who may join this tenant by plain invitation */}
        <Panel
          title="Email domains"
          eyebrow={
            org.emailDomains.length === 0
              ? "No domains — every invite needs approval"
              : `${org.emailDomains.length} owned · ${org.approvedExternalDomains.length} approved external`
          }
          className="lg:col-span-2"
        >
          <TenantDomainsEditor
            organizationId={org.id}
            initialEmailDomains={org.emailDomains}
            initialApprovedExternalDomains={org.approvedExternalDomains}
          />
          <div className="mt-4 border-t border-layer/10 pt-3">
            <div className="mb-1 font-mono text-[10px] uppercase tracking-label text-muted">
              Members from other domains ({externalMembers.length})
            </div>
            {externalMembers.length === 0 ? (
              <div className="font-mono text-[11px] text-muted">
                Every member&apos;s email domain is owned by or approved for this tenant.
              </div>
            ) : (
              <ul className="flex flex-col gap-1">
                {externalMembers.map((m) => (
                  <li
                    key={m.email}
                    className="flex items-center justify-between gap-2 rounded-md border border-gold/30 bg-gold/5 px-3 py-1.5 font-mono text-[11px]"
                  >
                    <span className="truncate text-text">{m.email}</span>
                    <span className="text-muted">
                      {m.role} · {m.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 font-mono text-[10px] text-muted">
              Existing memberships are never removed automatically. Allow the
              domain above, or remove the person on the{" "}
              <Link
                href={`/admin/orgs/${org.id}/users`}
                className="underline-offset-2 hover:underline"
              >
                tenant users page
              </Link>
              .
              {pendingApprovals.length > 0
                ? ` ${pendingApprovals.length} cross-domain invitation${pendingApprovals.length === 1 ? "" : "s"} for this tenant awaiting your approval on the portal.`
                : ""}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}

function Field({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "rose" | "emerald" | "violet";
}) {
  const tone =
    accent === "rose"
      ? "text-rose"
      : accent === "emerald"
        ? "text-emerald"
        : accent === "violet"
          ? "text-violet"
          : "text-text";
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className={`truncate ${tone}`}>{value}</dd>
    </>
  );
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** i;
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

