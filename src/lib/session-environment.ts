import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations, users, type Role } from "@/db/schema";

/**
 * BL-ACCESS-REQUEST phase 1 — one environment per session
 * (docs/design/BL-ACCESS-REQUEST.md §6).
 *
 * The session token carries one environment (`token.organizationId`). It
 * is set once: at sign-in when the person has exactly one, or by the
 * picker when they have more. The token refresh never chooses one; it
 * only checks that the person is still an active member of the
 * environment in the token, and ends the session when they are not.
 */

export type EnvironmentChoice = {
  organizationId: string;
  name: string;
  role: Role;
};

/** Every environment the person may enter now: active memberships of environments that are not disabled. */
export async function environmentsOf(userId: string): Promise<EnvironmentChoice[]> {
  return db
    .select({
      organizationId: memberships.organizationId,
      name: organizations.name,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.status, "active"),
        isNull(organizations.disabledAt),
      ),
    )
    .orderBy(asc(organizations.name));
}

/** The person's role in one environment, or null when they may not enter it. */
export async function roleIn(userId: string, organizationId: string): Promise<Role | null> {
  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.organizationId, organizationId),
        eq(memberships.status, "active"),
        isNull(organizations.disabledAt),
      ),
    )
    .limit(1);
  return m?.role ?? null;
}

export type SessionEnvironment = {
  isSuperadmin: boolean;
  disabled: boolean;
  /** The environment the session is in, or null (none yet). */
  organizationId: string | null;
  role: Role | null;
  /** More than one environment and none chosen yet: the picker comes first. */
  choose: boolean;
  /** The environment in the token may no longer be entered: the session ends. */
  ended: boolean;
};

/**
 * What the token refresh writes. `current` is the environment already in
 * the token. With one, it is kept while the person may still enter it, and
 * the session ends when they may not (removed, membership disabled, or the
 * environment disabled). With none, a person who has exactly one goes
 * straight in; one with more is sent to the picker.
 */
export async function resolveSessionEnvironment(
  userId: string,
  current: string | null,
): Promise<SessionEnvironment> {
  const [user] = await db
    .select({ isSuperadmin: users.isSuperadmin, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const base = { isSuperadmin: user?.isSuperadmin ?? false, disabled: !!user?.disabledAt };

  if (current) {
    const role = await roleIn(userId, current);
    if (!role) return { ...base, organizationId: null, role: null, choose: false, ended: true };
    return { ...base, organizationId: current, role, choose: false, ended: false };
  }

  const all = await environmentsOf(userId);
  if (all.length === 1) {
    return { ...base, organizationId: all[0]!.organizationId, role: all[0]!.role, choose: false, ended: false };
  }
  return { ...base, organizationId: null, role: null, choose: all.length > 1, ended: false };
}

/** The environment the person chose last, for the picker's "Last used" mark. It never selects one on its own. */
export async function lastEnvironmentOf(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: users.lastOrganizationId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.id ?? null;
}
