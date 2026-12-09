import "server-only";

import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { fileAccessGrants, memberships, opportunities, proposals, users } from "@/db/schema";
import { mayOpenProtected } from "@/lib/file-share-logic";

/**
 * BL-FILE-ACCESS part 1 (docs/design/BL-FILE-ACCESS.md §3; owner,
 * 2026-12-09: "Lead on each opportunity") — an opportunity's team leads:
 * its owner, and the proposal manager and capture manager of each of its
 * proposals. Admins (and a super admin acting in the company) act as a
 * lead on every opportunity. Only active, non-partner members of the
 * company count. A lead has no other new powers.
 */

export type LeadCheckUser = { id: string; role: string | null; isSuperadmin: boolean };

/** Pure: is this user a lead, given the opportunity's named leads? */
export function isLeadOf(user: LeadCheckUser, namedLeadIds: readonly string[]): boolean {
  if (user.role === "partner") return false;
  if (user.isSuperadmin || user.role === "admin") return true;
  return namedLeadIds.includes(user.id);
}

/**
 * The people named as leads of one opportunity of this company (owner,
 * proposal managers, capture managers), active non-partner members only.
 * Admins are not listed: they are leads by role.
 */
export async function opportunityLeadIds(i: { organizationId: string; opportunityId: string }): Promise<string[]> {
  const [opp] = await db
    .select({ ownerUserId: opportunities.ownerUserId })
    .from(opportunities)
    .where(and(eq(opportunities.id, i.opportunityId), eq(opportunities.organizationId, i.organizationId)))
    .limit(1);
  if (!opp) return [];
  const props = await db
    .select({ pm: proposals.proposalManagerUserId, cm: proposals.captureManagerUserId })
    .from(proposals)
    .where(and(eq(proposals.opportunityId, i.opportunityId), eq(proposals.organizationId, i.organizationId)));
  const named = new Set<string>();
  if (opp.ownerUserId) named.add(opp.ownerUserId);
  for (const p of props) {
    if (p.pm) named.add(p.pm);
    if (p.cm) named.add(p.cm);
  }
  if (named.size === 0) return [];
  const members = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, i.organizationId),
        inArray(memberships.userId, [...named]),
        eq(memberships.status, "active"),
        ne(memberships.role, "partner"),
      ),
    );
  return members.map((m) => m.userId);
}

/** Is this user a team lead of this opportunity (named, or an admin)? */
export async function isOpportunityLead(i: { organizationId: string; opportunityId: string; user: LeadCheckUser }): Promise<boolean> {
  if (i.user.role === "partner") return false;
  if (i.user.isSuperadmin || i.user.role === "admin") return true;
  return isLeadOf(i.user, await opportunityLeadIds(i));
}

/**
 * BL-FILE-ACCESS part 2a (design §5.2) — may this user open a protected
 * companion document of this opportunity? Admins, a super admin, the
 * pricing role, the opportunity's leads and the people named on the
 * file. The caller has already found the file in this company and
 * opportunity and knows it is protected.
 */
export async function mayOpenProtectedDocument(i: { organizationId: string; opportunityId: string; fileId: string; user: LeadCheckUser }): Promise<boolean> {
  const { user } = i;
  if (user.role === "partner") return false;
  if (mayOpenProtected({ role: user.role, isSuperadmin: user.isSuperadmin, isLead: false, isNamed: false })) return true;
  const [grant] = await db
    .select({ userId: fileAccessGrants.userId })
    .from(fileAccessGrants)
    .where(and(eq(fileAccessGrants.organizationId, i.organizationId), eq(fileAccessGrants.fileKind, "document"), eq(fileAccessGrants.fileId, i.fileId), eq(fileAccessGrants.userId, user.id)))
    .limit(1);
  if (grant) return true;
  return isLeadOf(user, await opportunityLeadIds(i));
}

/** The protected documents (of these) this user may open: one read of the grants, one of the leads. */
export async function openableProtectedDocumentIds(i: { organizationId: string; opportunityId: string; fileIds: readonly string[]; user: LeadCheckUser }): Promise<Set<string>> {
  const { user } = i;
  if (i.fileIds.length === 0 || user.role === "partner") return new Set();
  if (mayOpenProtected({ role: user.role, isSuperadmin: user.isSuperadmin, isLead: false, isNamed: false })) return new Set(i.fileIds);
  if (isLeadOf(user, await opportunityLeadIds(i))) return new Set(i.fileIds);
  const grants = await db
    .select({ fileId: fileAccessGrants.fileId })
    .from(fileAccessGrants)
    .where(and(eq(fileAccessGrants.organizationId, i.organizationId), eq(fileAccessGrants.fileKind, "document"), inArray(fileAccessGrants.fileId, [...i.fileIds]), eq(fileAccessGrants.userId, user.id)));
  return new Set(grants.map((g) => g.fileId));
}

/** The name a locked file tells people to ask: the first named lead, or "" (then "a team lead"). */
export async function leadNameForAccess(i: { organizationId: string; opportunityId: string }): Promise<string> {
  const ids = await opportunityLeadIds(i);
  if (ids.length === 0) return "";
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    // isolation: `user` is global (no organization_id); the ids are this company's active members (opportunityLeadIds).
    .where(inArray(users.id, ids));
  const first = ids.map((id) => rows.find((r) => r.id === id)).find(Boolean);
  return first?.name || first?.email || "";
}
