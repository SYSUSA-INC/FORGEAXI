import "server-only";

import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { memberships } from "@/db/schema";

/**
 * BL-TENANT-AUDIT 2026-12 (C-3, C-4, S-2): who counts as the team.
 *
 * A team member is an active membership of the environment with a team
 * role. Partner users (BL-ACCESS-REQUEST phase 3a) hold an active
 * membership too, but they are outsiders who see one opportunity through
 * the Partner workspace: they are never offered in a person picker,
 * never a reviewer, owner or lead, and never a notification recipient.
 */
export function teamMemberWhere(organizationId: string) {
  return and(eq(memberships.organizationId, organizationId), eq(memberships.status, "active"), ne(memberships.role, "partner"));
}

/**
 * The user ids a caller sent that are team members here. Every id a
 * caller sends (an owner, a lead, a reviewer) is checked against it
 * before it is stored, so a row never points at a person of another
 * environment or at a partner user.
 */
export async function teamMemberIds(organizationId: string, ids: readonly (string | null | undefined)[]): Promise<Set<string>> {
  const wanted = [...new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0))];
  if (wanted.length === 0) return new Set();
  const rows = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(teamMemberWhere(organizationId), inArray(memberships.userId, wanted)));
  return new Set(rows.map((r) => r.userId));
}

/** The refusal when any of the given (non-empty) ids is not a team member here, or null. */
export async function notTeamMembers(organizationId: string, ids: readonly (string | null | undefined)[]): Promise<string | null> {
  const wanted = ids.filter((id): id is string => typeof id === "string" && id.length > 0);
  if (wanted.length === 0) return null;
  const found = await teamMemberIds(organizationId, wanted);
  return wanted.every((id) => found.has(id)) ? null : "Choose a person on your team.";
}
