import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { allowlist, memberships, organizations, users } from "@/db/schema";
import { requireSuperadmin } from "@/lib/auth-helpers";
import { recordStaffRead } from "@/lib/staff-audit";
import { listPendingApprovals } from "@/lib/invite-approval";
import { listHeldAccessRequests } from "@/lib/access-requests";
import { pendingTrialRequestCount } from "@/lib/trial-requests";
import { AdminClient } from "./AdminClient";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams?: { tab?: string };
}) {
  const actor = await requireSuperadmin();
  // BL-NAV-WORKSPACES — the platform-admin sidebar deep-links the tabs;
  // the portal opens on its first tab, Overview, like the menu.
  const initialTab =
    searchParams?.tab === "users" || searchParams?.tab === "organizations" || searchParams?.tab === "overview"
      ? searchParams.tab
      : "overview";
  // C-15 (BL-TENANT-AUDIT part 2c-2): every company's people, read by staff.
  await recordStaffRead({ organizationId: null, actor: { userId: actor.id, email: actor.email }, action: "platform.admin_portal.view", resourceType: "platform", metadata: { tab: initialTab } });

  const orgRows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      createdAt: organizations.createdAt,
      disabledAt: organizations.disabledAt,
      memberCount: sql<number>`count(DISTINCT ${memberships.userId})`,
    })
    .from(organizations)
    .leftJoin(
      memberships,
      and(
        eq(memberships.organizationId, organizations.id),
        eq(memberships.status, "active"),
      ),
    )
    .groupBy(organizations.id)
    .orderBy(desc(organizations.createdAt));

  const pendingAdminInvites = await db
    .select({
      id: allowlist.id,
      email: allowlist.email,
      organizationId: allowlist.organizationId,
      invitedAt: allowlist.invitedAt,
      consumedAt: allowlist.consumedAt,
    })
    .from(allowlist)
    .where(
      and(
        eq(allowlist.revoked, false),
        isNull(allowlist.consumedAt),
        eq(allowlist.role, "admin"),
      ),
    );

  // BL-AUTH-DOMAIN — the platform admin's approval queue: cross-domain
  // invites every tenant admin has requested and nobody has approved.
  const approvals = await listPendingApprovals({});
  // BL-ACCESS-REQUEST phase 2b part 2 — access requests held because two
  // active environments list the domain (design §4.3).
  const heldRequests = (await listHeldAccessRequests()).map((r) => ({
    ...r,
    confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
  }));
  // BL-AUTH-ABUSE Slice 2b — Request-a-trial submissions waiting for a decision.
  const pendingTrialRequests = await pendingTrialRequestCount();

  const userRows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      isSuperadmin: users.isSuperadmin,
      disabledAt: users.disabledAt,
      emailVerified: users.emailVerified,
      createdAt: users.createdAt,
      mfaEnrolledAt: users.mfaEnrolledAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  const userMembershipRows = await db
    .select({
      userId: memberships.userId,
      organizationId: memberships.organizationId,
      organizationName: organizations.name,
      role: memberships.role,
      status: memberships.status,
    })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId));

  // BL-AUTH-ABUSE — how many people (any status) each workspace has, so
  // the delete dialog can name the workspaces only that person is in.
  const totalMembersByOrg = new Map<string, number>();
  for (const m of userMembershipRows) {
    totalMembersByOrg.set(m.organizationId, (totalMembersByOrg.get(m.organizationId) ?? 0) + 1);
  }

  const membershipsByUser = new Map<
    string,
    { organizationId: string; organizationName: string; role: string; status: string; sole: boolean }[]
  >();
  for (const m of userMembershipRows) {
    const list = membershipsByUser.get(m.userId) ?? [];
    list.push({
      organizationId: m.organizationId,
      organizationName: m.organizationName,
      role: m.role,
      status: m.status,
      sole: (totalMembersByOrg.get(m.organizationId) ?? 0) <= 1,
    });
    membershipsByUser.set(m.userId, list);
  }

  const pendingByOrg = new Map<
    string,
    { id: string; email: string; invitedAt: string }[]
  >();
  for (const i of pendingAdminInvites) {
    const list = pendingByOrg.get(i.organizationId) ?? [];
    list.push({
      id: i.id,
      email: i.email,
      invitedAt: i.invitedAt.toISOString(),
    });
    pendingByOrg.set(i.organizationId, list);
  }

  const orgs = orgRows.map((o) => ({
    id: o.id,
    name: o.name,
    slug: o.slug,
    createdAt: o.createdAt.toISOString(),
    disabled: !!o.disabledAt,
    memberCount: Number(o.memberCount),
    pendingAdminInvites: pendingByOrg.get(o.id) ?? [],
  }));

  const usersWithOrgs = userRows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    isSuperadmin: u.isSuperadmin,
    disabled: !!u.disabledAt,
    verified: !!u.emailVerified,
    mfaEnrolled: !!u.mfaEnrolledAt,
    createdAt: u.createdAt.toISOString(),
    memberships: membershipsByUser.get(u.id) ?? [],
  }));

  return (
    <AdminClient
      initialTab={initialTab}
      currentUserId={actor.id}
      orgs={orgs}
      users={usersWithOrgs}
      approvals={approvals}
      heldRequests={heldRequests}
      stats={{
        orgCount: orgs.length,
        userCount: usersWithOrgs.length,
        activeOrgs: orgs.filter((o) => !o.disabled).length,
        activeUsers: usersWithOrgs.filter((u) => !u.disabled).length,
        pendingAdminInvites: pendingAdminInvites.length,
        pendingApprovals: approvals.length,
        pendingTrialRequests,
      }}
    />
  );
}
