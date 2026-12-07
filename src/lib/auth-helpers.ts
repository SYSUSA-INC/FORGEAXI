import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { type Role } from "@/db/schema";
import { recordAuthDenied } from "@/lib/audit-log";
import { getActiveImpersonationSession } from "@/lib/impersonation";
import { CHOOSE_ENVIRONMENT_PATH } from "@/lib/session-policy";
import { findPartnerGrant } from "@/lib/partner-users";

export type SessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  isSuperadmin: boolean;
  organizationId: string | null;
  role: Role | null;
  /** BL-ACCESS-REQUEST phase 1 — more than one environment and none chosen yet. */
  choose?: boolean;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  // BL-STAB-8a-2 — until the second step passed, the person is not in.
  if (session.user.mfa !== "ok") return null;
  return session.user as SessionUser;
}

/** BL-STAB-8a-2 — the session between the password and the second step (the gate pages and their actions). */
export async function getPendingSession(): Promise<{ id: string; email: string | null; mfa: "pending" | "enrol"; pid: string } | null> {
  const session = await auth();
  if (!session?.user?.id || session.user.mfa === "ok" || !session.user.pid) return null;
  return { id: session.user.id, email: session.user.email ?? null, mfa: session.user.mfa, pid: session.user.pid };
}

/** A signed-in person, or one at the second step: what the enrolment actions accept. */
export async function requireAuthOrPending(): Promise<{ id: string; email: string | null; pending: { pid: string } | null }> {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in");
  const pending = session.user.mfa !== "ok" && session.user.pid ? { pid: session.user.pid } : null;
  return { id: session.user.id, email: session.user.email ?? null, pending };
}

/** BL-ACCESS-REQUEST phase 3a — where a partner user works (design §7.1). */
export const PARTNER_WORKSPACE_PATH = "/partner-work";

/**
 * Every gate below starts here, so a partner user is refused by every
 * existing screen, server action and API route without touching each one
 * (deny by default, design §7.1): the refusal is recorded and the person
 * is sent to the Partner workspace, whose own gates are
 * `requirePartnerUser` and `requirePartnerOpportunity`.
 */
export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (user.role === "partner" && !user.isSuperadmin) {
    await recordAuthDenied({ user, organizationId: user.organizationId, reason: "partner_user" });
    redirect(PARTNER_WORKSPACE_PATH);
  }
  return user;
}

export type PartnerContext = { user: SessionUser; organizationId: string; email: string };

/** The Partner workspace's own gate: a signed-in partner user, in the environment their session is in. */
export async function requirePartnerUser(): Promise<PartnerContext> {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  if (!user.organizationId) redirect(user.choose ? CHOOSE_ENVIRONMENT_PATH : "/onboarding");
  if (user.role !== "partner") redirect("/");
  return { user, organizationId: user.organizationId, email: (user.email ?? "").trim().toLowerCase() };
}

/**
 * A partner user and an active grant for this opportunity in the
 * session's environment. Anything else is recorded and refused; a revoked
 * grant closes at once because it is read on every call.
 */
export async function requirePartnerOpportunity(opportunityId: string): Promise<PartnerContext & { partnerId: string; grantId: string }> {
  const ctx = await requirePartnerUser();
  const grant = await findPartnerGrant(ctx.organizationId, opportunityId, { userId: ctx.user.id, email: ctx.email });
  if (!grant) {
    await recordAuthDenied({ user: ctx.user, organizationId: ctx.organizationId, reason: "no_partner_grant", metadata: { opportunityId } });
    redirect(PARTNER_WORKSPACE_PATH);
  }
  return { ...ctx, partnerId: grant.partnerId, grantId: grant.id };
}

/**
 * BL-ACCESS-REQUEST phase 1 — one environment per session: a person acts
 * only in the environment their session is in. A call for any other is
 * refused and recorded (`other_environment`), even where they are also a
 * member; they switch environment to work there. Super-admins (and their
 * impersonation) keep working as before.
 */
export async function requireOrgMember(orgId: string): Promise<SessionUser> {
  const user = await requireAuth();
  if (user.isSuperadmin) return user;
  if (user.organizationId !== orgId) {
    await recordAuthDenied({
      user,
      organizationId: user.organizationId,
      reason: "other_environment",
      attemptedOrgId: orgId,
    });
    redirect("/");
  }
  return user;
}

const ORG_ADMIN_ROLES: Role[] = ["admin"];

export async function requireOrgAdmin(orgId: string): Promise<SessionUser> {
  const user = await requireOrgMember(orgId);
  if (user.isSuperadmin) return user;
  if (user.role && ORG_ADMIN_ROLES.includes(user.role)) return user;
  await recordAuthDenied({
    user,
    organizationId: user.organizationId,
    reason: "not_org_admin",
    attemptedOrgId: orgId,
    metadata: { role: user.role ?? null },
  });
  redirect("/");
}

export async function requireSuperadmin(): Promise<SessionUser> {
  const user = await requireAuth();
  if (!user.isSuperadmin) {
    await recordAuthDenied({
      user,
      organizationId: user.organizationId,
      reason: "not_superadmin",
    });
    redirect("/");
  }
  return user;
}

export type CurrentOrgContext = {
  user: SessionUser;
  organizationId: string;
  /** BL-15 Phase B-3b — true when a super-admin is impersonating this org. */
  isImpersonating: boolean;
  /** Active impersonation session id (when isImpersonating === true). */
  impersonationSessionId?: string;
};

export async function requireCurrentOrg(): Promise<CurrentOrgContext> {
  const user = await requireAuth();

  // BL-15 Phase B-3b — super-admin impersonation override. When the
  // calling super-admin has an active session row + cookie, the
  // effective organizationId becomes the target tenant's. Every
  // downstream query and revalidation reads/writes as that tenant.
  // Mutations are blocked at the middleware layer; this helper does
  // NOT throw on impersonation so read-only browsing works.
  if (user.isSuperadmin) {
    const session = await getActiveImpersonationSession(user.id);
    if (session) {
      return {
        user,
        organizationId: session.targetOrganizationId,
        isImpersonating: true,
        impersonationSessionId: session.id,
      };
    }
  }

  if (!user.organizationId) redirect(user.choose ? CHOOSE_ENVIRONMENT_PATH : "/onboarding");
  return {
    user,
    organizationId: user.organizationId,
    isImpersonating: false,
  };
}
