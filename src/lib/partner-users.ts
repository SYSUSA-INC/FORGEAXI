import "server-only";
import { and, asc, count, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  allowlist,
  companies,
  memberships,
  notifications,
  opportunities,
  opportunityPartnerMembers,
  opportunityPartners,
  organizations,
  tenantSubscriptions,
  users,
  type OpportunityPartnerMemberStatus,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { recordStaffAudit } from "@/lib/staff-audit";
import { deliverInvite } from "@/lib/invite-send";
import { log } from "@/lib/log";
import { partnerAllowanceMessage, partnerAllowanceState } from "@/lib/partner-users-logic";
import { getCurrentTier } from "@/lib/subscription-gates";
import { issueToken } from "@/lib/tokens";
import { validateEmail } from "@/lib/validators";

/**
 * BL-ACCESS-REQUEST phase 3a (docs/design/BL-ACCESS-REQUEST.md §7.1 to
 * §7.3) — partner users: a partner company's person in the customer's
 * environment with the Partner role, admitted per opportunity by a row in
 * `opportunity_partner_member`.
 *
 * Owner, 2026-12-04: only admins make partner users; anyone else on the
 * team may ask, and nothing reaches the partner until an admin approves.
 * The customer's admin is the approval, so an invitation is never held
 * for a platform admin (the cross-domain rule is for team members). Each
 * plan includes a number of partner users, which a super admin can change
 * per customer; they are not team seats.
 *
 * Callers own auth and pass `organizationId` from the session.
 */
type Actor = { userId: string; email?: string | null; name?: string | null };
type Result = { ok: true; message: string; inviteUrl?: string | null; how?: GrantHow; emailSent?: boolean } | { ok: false; error: string };
type GrantHow = "existing_account" | "already_partner" | "invited";

const norm = (e: unknown) => String(e ?? "").trim().toLowerCase();

/**
 * BL-TENANT-AUDIT 2026-12 part 2c-3 (C-11) — whose grant a row is. A grant
 * is given to an address (the person may not have a sign-in yet), and is
 * the account's from the moment the account exists: `user_id` is filled
 * the first time the person is matched, and from then on the row is
 * matched by the account, never by the address alone. A row still
 * waiting for its account (`user_id` empty) matches the address.
 */
export type GrantHolder = { userId?: string | null; email?: string | null };

/** The account behind a holder: the given id, else the sign-in that owns the address. */
async function holderAccount(who: GrantHolder): Promise<{ userId: string | null; email: string }> {
  const email = norm(who.email);
  if (who.userId) return { userId: who.userId, email };
  if (!email) return { userId: null, email };
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return { userId: u?.id ?? null, email };
}

/** Fills `user_id` on this environment's rows given to the address before the account existed. */
async function linkPartnerGrants(organizationId: string, userId: string, email: string): Promise<void> {
  if (!email) return;
  await db
    .update(opportunityPartnerMembers)
    .set({ userId, updatedAt: new Date() })
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        isNull(opportunityPartnerMembers.userId),
        eq(opportunityPartnerMembers.email, email),
      ),
    );
}

/** The holder predicate: the account's rows, linking any still keyed by its address first. */
async function holderWhere(organizationId: string, who: GrantHolder): Promise<SQL | null> {
  const { userId, email } = await holderAccount(who);
  if (userId) {
    await linkPartnerGrants(organizationId, userId, email);
    return eq(opportunityPartnerMembers.userId, userId);
  }
  if (!email) return null;
  return and(isNull(opportunityPartnerMembers.userId), eq(opportunityPartnerMembers.email, email)) ?? null;
}

/** The grant `requirePartnerOpportunity` checks: active, this environment, this opportunity, this person. */
export async function findPartnerGrant(organizationId: string, opportunityId: string, who: GrantHolder): Promise<{ id: string; partnerId: string } | null> {
  if (!opportunityId) return null;
  const holder = await holderWhere(organizationId, who);
  if (!holder) return null;
  const [row] = await db
    .select({ id: opportunityPartnerMembers.id, partnerId: opportunityPartnerMembers.partnerId })
    .from(opportunityPartnerMembers)
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        eq(opportunityPartnerMembers.opportunityId, opportunityId),
        holder,
        eq(opportunityPartnerMembers.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export type PartnerWorkItem = { opportunityId: string; title: string; agency: string; solicitationNumber: string; responseDueDate: string | null; partnerName: string };

/** The Partner workspace's list: the opportunities this person holds an active grant for, and nothing else of them. */
export async function listPartnerWork(organizationId: string, who: GrantHolder): Promise<PartnerWorkItem[]> {
  const holder = await holderWhere(organizationId, who);
  if (!holder) return [];
  const rows = await db
    .select({
      opportunityId: opportunities.id,
      title: opportunities.title,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
      responseDueDate: opportunities.responseDueDate,
      partnerName: companies.name,
    })
    .from(opportunityPartnerMembers)
    .innerJoin(opportunities, and(eq(opportunities.id, opportunityPartnerMembers.opportunityId), eq(opportunities.organizationId, organizationId)))
    .innerJoin(opportunityPartners, and(eq(opportunityPartners.id, opportunityPartnerMembers.partnerId), eq(opportunityPartners.organizationId, organizationId)))
    .innerJoin(
      companies,
      and(eq(companies.id, opportunityPartners.companyId), eq(companies.organizationId, opportunityPartners.organizationId)),
    )
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        holder,
        eq(opportunityPartnerMembers.status, "active"),
      ),
    )
    .orderBy(asc(opportunities.responseDueDate), asc(opportunities.title));
  return rows.map((r) => ({ ...r, responseDueDate: r.responseDueDate ? r.responseDueDate.toISOString() : null }));
}

export type PartnerMemberView = { id: string; email: string; name: string; status: OpportunityPartnerMemberStatus; requestedBy: string | null; requestedAt: string; grantedAt: string | null; signedUp: boolean };

/** The live rows (asked for, or active) per partner of the opportunity, for its partner list. */
export async function listPartnerMembers(organizationId: string, opportunityId: string): Promise<Map<string, PartnerMemberView[]>> {
  const rows = await db
    .select({
      id: opportunityPartnerMembers.id,
      partnerId: opportunityPartnerMembers.partnerId,
      email: opportunityPartnerMembers.email,
      name: opportunityPartnerMembers.name,
      status: opportunityPartnerMembers.status,
      requestedAt: opportunityPartnerMembers.requestedAt,
      grantedAt: opportunityPartnerMembers.grantedAt,
      requestedBy: users.name,
      requestedByEmail: users.email,
    })
    .from(opportunityPartnerMembers)
    .leftJoin(users, eq(users.id, opportunityPartnerMembers.requestedByUserId))
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        eq(opportunityPartnerMembers.opportunityId, opportunityId),
        inArray(opportunityPartnerMembers.status, ["requested", "active"]),
      ),
    )
    .orderBy(asc(opportunityPartnerMembers.requestedAt));
  const emails = Array.from(new Set(rows.map((r) => r.email)));
  const signedUp = new Set<string>();
  if (emails.length > 0) {
    const members = await db
      .select({ email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "partner"), inArray(users.email, emails)));
    for (const m of members) if (m.email) signedUp.add(m.email);
  }
  const out = new Map<string, PartnerMemberView[]>();
  for (const r of rows) {
    const list = out.get(r.partnerId) ?? [];
    list.push({
      id: r.id,
      email: r.email,
      name: r.name,
      status: r.status,
      requestedBy: r.requestedBy || r.requestedByEmail || null,
      requestedAt: r.requestedAt.toISOString(),
      grantedAt: r.grantedAt?.toISOString() ?? null,
      signedUp: signedUp.has(r.email),
    });
    out.set(r.partnerId, list);
  }
  return out;
}

/** Partner users in use: active Partner memberships plus open Partner invitations. */
export async function partnerUsersUsed(organizationId: string): Promise<number> {
  const [m] = await db
    .select({ n: count() })
    .from(memberships)
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "partner"), eq(memberships.status, "active")));
  const [i] = await db
    .select({ n: count() })
    .from(allowlist)
    .where(and(eq(allowlist.organizationId, organizationId), eq(allowlist.role, "partner"), eq(allowlist.revoked, false), isNull(allowlist.consumedAt)));
  return Number(m?.n ?? 0) + Number(i?.n ?? 0);
}

export async function partnerAllowance(organizationId: string): Promise<{ used: number; limit: number }> {
  const tier = await getCurrentTier(organizationId);
  return { used: await partnerUsersUsed(organizationId), limit: tier?.effectiveQuotas.partnerUsersIncluded ?? 0 };
}

/**
 * A super admin sets this customer's partner-user allowance (owner,
 * 2026-12-04: "The Super Admin should be able to adjust that quota or
 * allow for a free allowance"), or `null` to go back to the plan's. The
 * note is required and audited with the old and new values.
 */
export async function setPartnerAllowanceOverride(input: { organizationId: string; value: number | null; note: string; actor: Actor }): Promise<{ ok: true } | { ok: false; error: string }> {
  const note = String(input.note ?? "").trim().slice(0, 500);
  if (!note) return { ok: false, error: "Say why in the note." };
  const value = input.value === null ? null : Math.trunc(Number(input.value));
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > 10000)) return { ok: false, error: "Enter a whole number from 0 to 10,000." };
  const [row] = await db
    .select({ overrides: tenantSubscriptions.customOverrides })
    .from(tenantSubscriptions)
    .where(eq(tenantSubscriptions.organizationId, input.organizationId))
    .limit(1);
  if (!row) return { ok: false, error: "This organization has no plan yet." };
  const overrides = (row.overrides ?? {}) as { quotas?: Record<string, number> } & Record<string, unknown>;
  const { partnerUsersIncluded: previous, ...otherQuotas } = overrides.quotas ?? {};
  const quotas = value === null ? otherQuotas : { ...otherQuotas, partnerUsersIncluded: value };
  await db
    .update(tenantSubscriptions)
    .set({ customOverrides: { ...overrides, quotas } as typeof row.overrides, updatedAt: new Date() })
    .where(eq(tenantSubscriptions.organizationId, input.organizationId));
  await recordAudit({
    organizationId: input.organizationId,
    actor: input.actor,
    action: "admin.partner_allowance.update",
    resourceType: "tenant_subscription",
    metadata: { from: previous ?? null, to: value, note },
  });
  return { ok: true };
}

async function loadTarget(organizationId: string, opportunityId: string, partnerId: string) {
  const [row] = await db
    .select({ opportunityTitle: opportunities.title, partnerName: companies.name, orgName: organizations.name })
    .from(opportunityPartners)
    .innerJoin(opportunities, and(eq(opportunities.id, opportunityPartners.opportunityId), eq(opportunities.organizationId, organizationId)))
    .innerJoin(
      companies,
      and(eq(companies.id, opportunityPartners.companyId), eq(companies.organizationId, opportunityPartners.organizationId)),
    )
    .innerJoin(organizations, eq(organizations.id, opportunityPartners.organizationId))
    .where(and(eq(opportunityPartners.id, partnerId), eq(opportunityPartners.opportunityId, opportunityId), eq(opportunityPartners.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

/**
 * "Make partner user" (design §7.3). An admin's request is granted at
 * once; anyone else's waits for an admin, who is told in the inbox.
 */
export async function requestPartnerUser(input: {
  organizationId: string;
  opportunityId: string;
  partnerId: string;
  email: unknown;
  name: unknown;
  actor: Actor;
  isAdmin: boolean;
  attestUsPerson?: boolean;
}): Promise<Result> {
  const { organizationId, opportunityId, partnerId, actor } = input;
  const email = norm(input.email);
  const name = String(input.name ?? "").trim().slice(0, 200);
  const emailError = validateEmail(email);
  if (!email || emailError) return { ok: false, error: emailError ?? "Enter the person's email address." };
  const target = await loadTarget(organizationId, opportunityId, partnerId);
  if (!target) return { ok: false, error: "That partner is not on this opportunity." };
  const refusal = await teamConflict(organizationId, email);
  if (refusal) return { ok: false, error: refusal };

  const [live] = await db
    .select({ id: opportunityPartnerMembers.id, status: opportunityPartnerMembers.status })
    .from(opportunityPartnerMembers)
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        eq(opportunityPartnerMembers.opportunityId, opportunityId),
        eq(opportunityPartnerMembers.email, email),
        inArray(opportunityPartnerMembers.status, ["requested", "active"]),
      ),
    )
    .limit(1);
  if (live?.status === "active") return { ok: false, error: "That person is already a partner user on this opportunity." };
  if (live && !input.isAdmin) return { ok: false, error: "That person has already been asked for; an admin will decide." };

  let memberId = live?.id;
  if (!memberId) {
    const [row] = await db
      .insert(opportunityPartnerMembers)
      .values({ organizationId, opportunityId, partnerId, email, name, status: "requested", requestedByUserId: actor.userId })
      .returning({ id: opportunityPartnerMembers.id });
    if (!row) return { ok: false, error: "Could not save the request." };
    memberId = row.id;
  }

  if (!input.isAdmin) {
    await recordAudit({
      organizationId,
      actor,
      action: "partner_user.request",
      resourceType: "opportunity_partner_member",
      resourceId: memberId,
      metadata: { opportunityId, partnerId, email },
    });
    await notifyAdmins(organizationId, opportunityId, `${actor.name || actor.email || "A teammate"} asked to make ${name || email} (${target.partnerName}) a partner user on ${target.opportunityTitle}. Approve or reject it on the opportunity's Partners tab.`);
    return { ok: true, message: "Asked. An admin approves it before the partner hears anything." };
  }
  return grant({ organizationId, opportunityId, memberId, email, actor, target, wasRequested: !!live, attestUsPerson: input.attestUsPerson === true });
}

/** An admin approves or rejects a teammate's request. A rejection's reason is audited (convention 16). */
export async function decidePartnerRequest(input: { organizationId: string; memberId: string; approve: boolean; reason?: string; actor: Actor; attestUsPerson?: boolean }): Promise<Result> {
  const { organizationId, actor } = input;
  const [row] = await db
    .select({ id: opportunityPartnerMembers.id, opportunityId: opportunityPartnerMembers.opportunityId, partnerId: opportunityPartnerMembers.partnerId, email: opportunityPartnerMembers.email, status: opportunityPartnerMembers.status, requestedByUserId: opportunityPartnerMembers.requestedByUserId })
    .from(opportunityPartnerMembers)
    .where(and(eq(opportunityPartnerMembers.organizationId, organizationId), eq(opportunityPartnerMembers.id, input.memberId)))
    .limit(1);
  if (!row || row.status !== "requested") return { ok: false, error: "That request is no longer waiting." };
  if (!input.approve) {
    const reason = String(input.reason ?? "").trim().slice(0, 500);
    if (!reason) return { ok: false, error: "Say why, so the teammate who asked knows." };
    // C-17 (BL-TENANT-AUDIT part 2c): audit only a rejection that landed; a racing decision wins once.
    const [hit] = await db
      .update(opportunityPartnerMembers)
      .set({ status: "rejected", decidedReason: reason, grantedByUserId: actor.userId, updatedAt: new Date() })
      .where(and(eq(opportunityPartnerMembers.organizationId, organizationId), eq(opportunityPartnerMembers.id, row.id), eq(opportunityPartnerMembers.status, "requested")))
      .returning({ id: opportunityPartnerMembers.id });
    if (!hit) return { ok: false, error: "That request is no longer waiting." };
    await recordAudit({
      organizationId,
      actor,
      action: "partner_user.reject",
      resourceType: "opportunity_partner_member",
      resourceId: row.id,
      metadata: { opportunityId: row.opportunityId, partnerId: row.partnerId, email: row.email, reason },
    });
    if (row.requestedByUserId) {
      await notifyUsers(organizationId, [row.requestedByUserId], row.opportunityId, "Partner user request rejected", `An admin rejected making ${row.email} a partner user: ${reason}`);
    }
    return { ok: true, message: "Rejected. The teammate who asked is told why." };
  }
  const target = await loadTarget(organizationId, row.opportunityId, row.partnerId);
  if (!target) return { ok: false, error: "That partner is no longer on this opportunity." };
  const refusal = await teamConflict(organizationId, row.email);
  if (refusal) return { ok: false, error: refusal };
  return grant({ organizationId, opportunityId: row.opportunityId, memberId: row.id, email: row.email, actor, target, wasRequested: true, attestUsPerson: input.attestUsPerson === true });
}

/** Take a partner user's access to this opportunity away; it closes on their next click. */
export async function revokePartnerUser(input: { organizationId: string; memberId: string; actor: Actor }): Promise<Result> {
  const { organizationId, actor } = input;
  const [row] = await db
    .update(opportunityPartnerMembers)
    .set({ status: "revoked", revokedAt: new Date(), revokedByUserId: actor.userId, updatedAt: new Date() })
    .where(and(eq(opportunityPartnerMembers.organizationId, organizationId), eq(opportunityPartnerMembers.id, input.memberId), eq(opportunityPartnerMembers.status, "active")))
    .returning({ id: opportunityPartnerMembers.id, opportunityId: opportunityPartnerMembers.opportunityId, email: opportunityPartnerMembers.email });
  if (!row) return { ok: false, error: "That access is already closed." };
  await recordAudit({
    organizationId,
    actor,
    action: "partner_user.revoke",
    resourceType: "opportunity_partner_member",
    resourceId: row.id,
    metadata: { opportunityId: row.opportunityId, email: row.email },
  });
  return { ok: true, message: "Access removed." };
}

/**
 * BL-TENANT-AUDIT 2026-12 (C-1): a person removed from the environment
 * loses every partner grant they held here, active or asked for: without
 * this a person made a partner user again later would find every old
 * opportunity open again with no admin deciding it. Since part 2c-3
 * (C-11) the grants are found by account, and by address only while they
 * wait for one. Returns how many grants were closed; audits when any were.
 */
export async function revokeAllPartnerGrants(input: { organizationId: string; userId: string; actor: Actor; reason: string }): Promise<number> {
  const { organizationId, actor } = input;
  const [person] = await db.select({ email: users.email }).from(users).where(eq(users.id, input.userId)).limit(1);
  const email = norm(person?.email);
  if (!email) return 0;
  const closed = await db
    .update(opportunityPartnerMembers)
    .set({ status: "revoked", revokedAt: new Date(), revokedByUserId: actor.userId, updatedAt: new Date() })
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        // C-11: the account's grants, and any still waiting for it under its address.
        or(eq(opportunityPartnerMembers.userId, input.userId), and(isNull(opportunityPartnerMembers.userId), eq(opportunityPartnerMembers.email, email))),
        inArray(opportunityPartnerMembers.status, ["active", "requested"]),
      ),
    )
    .returning({ id: opportunityPartnerMembers.id, opportunityId: opportunityPartnerMembers.opportunityId });
  if (closed.length > 0) {
    await recordAudit({
      organizationId,
      actor,
      action: "partner_user.revoke_all",
      resourceType: "user",
      resourceId: input.userId,
      metadata: { email, reason: input.reason, grants: closed.length, opportunityIds: closed.map((c) => c.opportunityId) },
    });
  }
  return closed.length;
}

/**
 * BL-TENANT-AUDIT 2026-12 part 2c-3 (C-11): when a super admin deletes
 * accounts, their partner grants close in every environment. The account
 * key on a grant empties when the account goes (`ON DELETE SET NULL`), so
 * without this a grant would fall back to the address and open again for
 * whoever next signs up with it. Call it after the accounts are deleted.
 * Audited in each environment and in the staff log; returns how many
 * grants were closed.
 */
export async function revokeGrantsOfDeletedAccounts(input: { people: { id: string; email: string }[]; actor: Actor }): Promise<number> {
  const ids = input.people.map((p) => p.id);
  const emails = [...new Set(input.people.map((p) => norm(p.email)).filter(Boolean))];
  if (emails.length === 0) return 0;
  const live = await db
    .select({ id: opportunityPartnerMembers.id, organizationId: opportunityPartnerMembers.organizationId })
    .from(opportunityPartnerMembers)
    // isolation: platform-wide by design — the deleted accounts' own grants, in every environment (super admin only)
    .where(
      and(
        inArray(opportunityPartnerMembers.email, emails),
        or(isNull(opportunityPartnerMembers.userId), inArray(opportunityPartnerMembers.userId, ids)),
        inArray(opportunityPartnerMembers.status, ["active", "requested"]),
      ),
    );
  let total = 0;
  for (const organizationId of new Set(live.map((r) => r.organizationId))) {
    const rowIds = live.filter((r) => r.organizationId === organizationId).map((r) => r.id);
    const closed = await db
      .update(opportunityPartnerMembers)
      .set({ status: "revoked", revokedAt: new Date(), revokedByUserId: input.actor.userId, updatedAt: new Date() })
      .where(
        and(
          eq(opportunityPartnerMembers.organizationId, organizationId),
          inArray(opportunityPartnerMembers.id, rowIds),
          inArray(opportunityPartnerMembers.status, ["active", "requested"]),
        ),
      )
      .returning({ opportunityId: opportunityPartnerMembers.opportunityId, email: opportunityPartnerMembers.email });
    if (closed.length === 0) continue;
    total += closed.length;
    await recordStaffAudit({
      organizationId,
      targetOrganizationId: organizationId,
      actor: input.actor,
      action: "partner_user.revoke_all",
      resourceType: "user",
      resourceId: ids.length === 1 ? ids[0]! : "bulk",
      metadata: { reason: "account_deleted", grants: closed.length, emails: [...new Set(closed.map((c) => c.email))].slice(0, 50), opportunityIds: closed.map((c) => c.opportunityId) },
    });
  }
  return total;
}

/** A team member (or an open team invitation) cannot also be a partner user here. */
async function teamConflict(organizationId: string, email: string): Promise<string | null> {
  const [member] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.organizationId, organizationId), eq(users.email, email)))
    .limit(1);
  if (member && member.role !== "partner") return "That address belongs to someone on your team.";
  const [invite] = await db
    .select({ role: allowlist.role })
    .from(allowlist)
    .where(and(eq(allowlist.organizationId, organizationId), eq(allowlist.email, email), eq(allowlist.revoked, false), isNull(allowlist.consumedAt)))
    .limit(1);
  if (invite && invite.role !== "partner") return "That address has an open team invitation.";
  return null;
}

async function grant(input: {
  organizationId: string;
  opportunityId: string;
  memberId: string;
  email: string;
  actor: Actor;
  target: { opportunityTitle: string; partnerName: string; orgName: string };
  wasRequested: boolean;
  /** The admin's "this person is a US person" tick, required in an ITAR-restricted environment. */
  attestUsPerson: boolean;
}): Promise<Result> {
  const { organizationId, email, actor, target } = input;
  const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  const [membership] = existingUser
    ? await db
        .select({ role: memberships.role, usPersonAttested: memberships.usPersonAttested })
        .from(memberships)
        .where(and(eq(memberships.organizationId, organizationId), eq(memberships.userId, existingUser.id)))
        .limit(1)
    : [];
  const [openInvite] = await db
    .select({ id: allowlist.id })
    .from(allowlist)
    .where(and(eq(allowlist.organizationId, organizationId), eq(allowlist.email, email), eq(allowlist.role, "partner"), eq(allowlist.revoked, false), isNull(allowlist.consumedAt)))
    .limit(1);

  // BL-TENANT-AUDIT 2026-12 (C-2): an ITAR-restricted environment admits a partner user only with the
  // same US-person attestation as any invitation (BL-ITAR-TAG), unless their membership already carries it.
  const [env] = await db.select({ itarRestricted: organizations.itarRestricted }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const attested = input.attestUsPerson || !!membership?.usPersonAttested;
  if (env?.itarRestricted && !attested) {
    return { ok: false, error: "This environment is ITAR-restricted. Confirm the person is a US person before giving them access." };
  }
  const attestation = input.attestUsPerson ? { usPersonAttested: true, usPersonAttestedAt: new Date() } : {};

  // A new person takes one of the plan's partner users; a further opportunity for the same person does not.
  if (!membership && !openInvite) {
    const allowance = await partnerAllowance(organizationId);
    const state = partnerAllowanceState(allowance);
    if (state !== "room") return { ok: false, error: partnerAllowanceMessage(allowance) };
  }

  let inviteUrl: string | null = null;
  let how: GrantHow = "already_partner";
  let emailSent = false;
  if (!membership && existingUser) {
    // Already has a ForgeAXI sign-in (for example their own company's): add the membership; their own environment learns nothing.
    await db.insert(memberships).values({ userId: existingUser.id, organizationId, role: "partner", status: "active", ...attestation }).onConflictDoNothing();
    how = "existing_account";
  } else if (!membership) {
    let inviteId = openInvite?.id;
    if (!inviteId) {
      const [row] = await db
        .insert(allowlist)
        .values({ email, organizationId, role: "partner", invitedByUserId: actor.userId, crossDomain: false, ...attestation })
        .returning({ id: allowlist.id });
      if (!row) return { ok: false, error: "Could not create the invitation." };
      inviteId = row.id;
    }
    const token = await issueToken("invite", inviteId);
    const delivery = await deliverInvite({
      to: email,
      inviteId,
      token,
      organizationName: target.orgName,
      inviterName: actor.name || actor.email || "A team member",
      role: "partner",
      tag: "[partner-users]",
    });
    inviteUrl = delivery.inviteUrl;
    emailSent = delivery.emailSent;
    how = "invited";
  }

  await db
    .update(opportunityPartnerMembers)
    .set({ status: "active", userId: existingUser?.id ?? null, grantedByUserId: actor.userId, grantedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(opportunityPartnerMembers.organizationId, organizationId), eq(opportunityPartnerMembers.id, input.memberId)));
  await recordAudit({
    organizationId,
    actor,
    action: input.wasRequested ? "partner_user.approve" : "partner_user.grant",
    resourceType: "opportunity_partner_member",
    resourceId: input.memberId,
    metadata: { opportunityId: input.opportunityId, email, how, itarRestricted: !!env?.itarRestricted, usPersonAttested: attested },
  });
  const message =
    how === "invited"
      ? `Invitation sent to ${email}. They see only this opportunity in the Partner workspace.`
      : how === "existing_account"
        ? `${email} already has a ForgeAXI sign-in; your environment now appears in their list.`
        : `${email} can now open this opportunity in the Partner workspace.`;
  return { ok: true, message, inviteUrl, how, emailSent };
}

/**
 * BL-ACCESS-REQUEST phase 4 (design §7.4) — an admin approves a partner
 * colleague's request from the Users page's Requests tab: the Partner role
 * and the grant for the link's opportunity and partner company. The same
 * rules as "Make partner user": not someone on the team, and a new person
 * takes one of the plan's partner users. The caller checked the link's
 * refusal rules and owns the admin gate.
 */
export async function grantColleagueRequest(input: {
  organizationId: string;
  opportunityId: string;
  partnerId: string;
  email: string;
  name: string;
  requestedByUserId: string | null;
  actor: Actor;
  attestUsPerson?: boolean;
}): Promise<Result> {
  const { organizationId, opportunityId, partnerId, actor } = input;
  const email = norm(input.email);
  const target = await loadTarget(organizationId, opportunityId, partnerId);
  if (!target) return { ok: false, error: "That partner is no longer on this opportunity." };
  const refusal = await teamConflict(organizationId, email);
  if (refusal) return { ok: false, error: refusal };
  const [live] = await db
    .select({ id: opportunityPartnerMembers.id, status: opportunityPartnerMembers.status })
    .from(opportunityPartnerMembers)
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, organizationId),
        eq(opportunityPartnerMembers.opportunityId, opportunityId),
        eq(opportunityPartnerMembers.email, email),
        inArray(opportunityPartnerMembers.status, ["requested", "active"]),
      ),
    )
    .limit(1);
  if (live?.status === "active") return { ok: false, error: "That person is already a partner user on this opportunity." };
  let memberId = live?.id;
  if (!memberId) {
    const [row] = await db
      .insert(opportunityPartnerMembers)
      .values({ organizationId, opportunityId, partnerId, email, name: input.name.slice(0, 200), status: "requested", requestedByUserId: input.requestedByUserId })
      .returning({ id: opportunityPartnerMembers.id });
    if (!row) return { ok: false, error: "Could not save the request." };
    memberId = row.id;
  }
  return grant({ organizationId, opportunityId, memberId, email, actor, target, wasRequested: true, attestUsPerson: input.attestUsPerson === true });
}

async function notifyAdmins(organizationId: string, opportunityId: string, body: string): Promise<void> {
  const admins = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "admin"), eq(memberships.status, "active")));
  await notifyUsers(organizationId, admins.map((a) => a.userId), opportunityId, "Partner user request", body);
}

/** In-app notices (no email in phase 3a): the request is on the opportunity's Partners tab either way. */
async function notifyUsers(organizationId: string, userIds: string[], opportunityId: string, subject: string, body: string): Promise<void> {
  try {
    if (userIds.length === 0) return;
    await db.insert(notifications).values(
      userIds.map((recipientUserId) => ({
        organizationId,
        recipientUserId,
        kind: "access_request" as const,
        subject,
        body,
        linkPath: `/opportunities/${opportunityId}/partners`,
      })),
    );
  } catch (err) {
    // The request is saved either way; the Partners tab shows it.
    log.warn("[partner-users]", "admin notification failed", { organizationId, opportunityId, error: err instanceof Error ? err.message : String(err) });
  }
}
