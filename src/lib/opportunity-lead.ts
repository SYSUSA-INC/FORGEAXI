import "server-only";

import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { memberships, opportunities, proposals } from "@/db/schema";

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
