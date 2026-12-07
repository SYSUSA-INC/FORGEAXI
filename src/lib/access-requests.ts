/**
 * BL-ACCESS-REQUEST phase 2a — a company person asks to join
 * (docs/design/BL-ACCESS-REQUEST.md §4).
 *
 *   submitAccessRequest   — the public form's write: an `unconfirmed`
 *                           row and the confirmation email. Nothing is
 *                           looked up, so the reply and its timing are
 *                           the same for every address (decision 5).
 *   confirmAccessRequest  — the confirmation link: consumes the one-time
 *                           token, then routes the request by its
 *                           domain (design §4.3) and tells the person
 *                           by email only what the owner of the address
 *                           may know.
 *
 * Phase 2b part 2 adds the signed-in path (§4.2:
 * canRequestCompanyAccess, submitSignedInAccessRequest) and the platform
 * admins' held requests (§4.3: listHeldAccessRequests,
 * decideHeldAccessRequest). All of them route through routeRequest.
 *
 * Public and pre-tenant: a request belongs to no environment until it is
 * routed, so these take no session. Callers own auth gates, rate limits
 * and bot checks. The admin side is in access-request-admin.ts; phase 2c
 * adds reminders and expiry.
 */
import "server-only";

import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, memberships, organizations, users, type AccessRequestStatus, type AccessRequestVia } from "@/db/schema";
import { releaseWaitingRequests } from "@/lib/access-request-admin";
import { decideRoute, ACCESS_REQUEST_LIMITS, PARTNER_LINK_REFUSAL_TEXT, type AccessRequestInput, type RouteDecision } from "@/lib/access-request-logic";
import { recordAudit } from "@/lib/audit-log";
import {
  sendAccessRequestAlreadyMemberEmail,
  sendAccessRequestConfirmEmail,
  sendAccessRequestRejectedEmail,
  sendAccessRequestUnroutedEmail,
} from "@/lib/email";
import { domainOf, isPublicEmailDomain } from "@/lib/email-domain";
import { log } from "@/lib/log";
import { partnerRequestRefusal } from "@/lib/partner-request-links";
import { findPartnerGrant } from "@/lib/partner-users";
import { consumeToken, issueToken } from "@/lib/tokens";

const DAY_MS = 86_400_000;

/** Write the request and send the confirmation link. */
export async function submitAccessRequest(input: { value: AccessRequestInput; sourceIp: string }): Promise<{ requestId: string }> {
  const { value } = input;
  const [row] = await db
    .insert(accessRequests)
    .values({
      email: value.email,
      emailDomain: value.emailDomain,
      name: value.name,
      jobTitle: value.jobTitle,
      note: value.note,
      status: "unconfirmed",
      via: "form",
      sourceIp: input.sourceIp.slice(0, 64),
    })
    .returning({ id: accessRequests.id });
  const requestId = row!.id;
  const token = await issueToken("access-request", requestId);
  try {
    await sendAccessRequestConfirmEmail({ to: value.email, requestId, token });
  } catch (err) {
    // The reply stays the same; the person can ask again.
    log.warn("[access-requests]", "confirmation email failed", { requestId, error: err instanceof Error ? err.message : String(err) });
  }
  return { requestId };
}

export type ConfirmResult = { ok: true; decision: RouteDecision["kind"] | "already_confirmed" } | { ok: false };

/**
 * Confirm the address and route the request. `ok: false` only when the
 * link is unknown, used or expired; every routing outcome is `ok: true`
 * and the page shows the same sentence for all of them. The decision is
 * returned for tests and logs, never shown.
 */
export async function confirmAccessRequest(input: { requestId: string; token: string }): Promise<ConfirmResult> {
  if (!/^[0-9a-f-]{36}$/i.test(input.requestId) || !input.token) return { ok: false };
  const [request] = await db
    .select({
      id: accessRequests.id,
      email: accessRequests.email,
      emailDomain: accessRequests.emailDomain,
      status: accessRequests.status,
      via: accessRequests.via,
      organizationId: accessRequests.organizationId,
      opportunityId: accessRequests.opportunityId,
      partnerId: accessRequests.partnerId,
    })
    .from(accessRequests)
    .where(eq(accessRequests.id, input.requestId))
    .limit(1);
  if (!request) return { ok: false };
  if (!(await consumeToken("access-request", request.id, input.token))) return { ok: false };
  if (request.status !== "unconfirmed") return { ok: true, decision: "already_confirmed" };
  if (request.via === "partner_link" && request.organizationId && request.opportunityId) {
    const decision = await routePartnerRequest({ ...request, organizationId: request.organizationId, opportunityId: request.opportunityId });
    return { ok: true, decision };
  }
  const decision = await routeRequest({ ...request, via: "form", fromStatus: "unconfirmed" });
  return { ok: true, decision };
}

/**
 * Phase 4 (design §7.4) — a partner colleague's confirmed request goes to
 * the customer the link named, not by the address's domain. Refused (and
 * the person told why) if the opportunity closed, the partner was removed
 * or the link's maker lost access since the link was made.
 */
async function routePartnerRequest(request: {
  id: string;
  email: string;
  emailDomain: string;
  organizationId: string;
  opportunityId: string;
  partnerId: string | null;
}): Promise<RouteDecision["kind"]> {
  const refusal = await partnerRequestRefusal(request.id, request.organizationId);
  const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, request.organizationId)).limit(1);
  if (refusal) {
    const now = new Date();
    const reason = refusal === "unknown" ? "The link this request came from no longer works." : PARTNER_LINK_REFUSAL_TEXT[refusal];
    await db
      .update(accessRequests)
      .set({ status: "unrouted", confirmedAt: now, decidedAt: now, decisionReason: reason, updatedAt: now })
      .where(and(eq(accessRequests.id, request.id), eq(accessRequests.organizationId, request.organizationId), eq(accessRequests.status, "unconfirmed")));
    try {
      await sendAccessRequestRejectedEmail({ to: request.email, reason, organizationName: org?.name });
    } catch (err) {
      log.warn("[access-requests]", "refusal email failed", { requestId: request.id, error: err instanceof Error ? err.message : String(err) });
    }
    return "unrouted";
  }
  return routeRequest({
    ...request,
    via: "partner_link",
    fromStatus: "unconfirmed",
    link: { organizationId: request.organizationId, opportunityId: request.opportunityId, partnerId: request.partnerId, organizationName: org?.name ?? "" },
  });
}

/**
 * Route a confirmed request by its domain (design §4.3) and tell the
 * person by email only what the owner of the address may know. Shared by
 * the confirmation link, the signed-in menu item (§4.2) and a platform
 * admin re-routing a held request once the domains are fixed. The update
 * keys on the request id and `fromStatus`, so a request is routed once.
 */
async function routeRequest(request: {
  id: string;
  email: string;
  emailDomain: string;
  via: AccessRequestVia;
  fromStatus: "unconfirmed" | "held";
  /** Phase 4: routed by a partner colleague link to this one environment. */
  link?: { organizationId: string; opportunityId: string; partnerId: string | null; organizationName: string };
}): Promise<RouteDecision["kind"]> {
  const { link } = request;
  // Every active environment that lists the domain, not the first one.
  const owners = link ? [{ id: link.organizationId }] : await activeOwnersOf(request.emailDomain);
  const organizationId = owners.length === 1 ? owners[0]!.id : null;

  let activeMember = false;
  let openRequestExists = false;
  let recentRejectionReason: string | null = null;
  if (organizationId) {
    if (link) {
      // Phase 4: "already a member" means already working on this opportunity as a partner user.
      activeMember = !!(await findPartnerGrant(organizationId, link.opportunityId, { email: request.email }));
    } else {
      const [member] = await db
        .select({ userId: memberships.userId })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.organizationId, organizationId), eq(users.email, request.email), eq(memberships.status, "active")))
        .limit(1);
      activeMember = !!member;
    }
    const [open] = await db
      .select({ id: accessRequests.id })
      .from(accessRequests)
      .where(and(eq(accessRequests.organizationId, organizationId), eq(accessRequests.email, request.email), eq(accessRequests.status, "open")))
      .limit(1);
    openRequestExists = !!open;
    const since = new Date(Date.now() - ACCESS_REQUEST_LIMITS.recentRejectionDays * DAY_MS);
    const [rejected] = await db
      .select({ reason: accessRequests.decisionReason })
      .from(accessRequests)
      .where(
        and(
          eq(accessRequests.organizationId, organizationId),
          eq(accessRequests.email, request.email),
          eq(accessRequests.status, "rejected"),
          gt(accessRequests.decidedAt, since),
        ),
      )
      .orderBy(desc(accessRequests.decidedAt))
      .limit(1);
    recentRejectionReason = rejected ? rejected.reason : null;
  }

  let decision = decideRoute({ owners: owners.map((o) => o.id), activeMember, openRequestExists, recentRejectionReason });
  // Still two owners: a held request stays held, untouched.
  if (decision.kind === "held" && request.fromStatus === "held") return "held";
  const now = new Date();
  const status: AccessRequestStatus = decision.kind;
  const routedTo = "organizationId" in decision ? decision.organizationId : null;
  const confirmedAt = request.fromStatus === "unconfirmed" ? { confirmedAt: now } : {};
  try {
    await db
      .update(accessRequests)
      .set({
        status,
        organizationId: routedTo,
        ...confirmedAt,
        // Reaches the admins when released below: at most 30 a day per
        // environment (design §4.4).
        routedAt: null,
        decisionReason: decision.kind === "refused_recent" ? decision.reason : "",
        decidedAt: decision.kind === "refused_recent" ? now : null,
        updatedAt: now,
      })
      .where(and(eq(accessRequests.id, request.id), eq(accessRequests.status, request.fromStatus)));
  } catch (err) {
    // Two confirmations racing into one environment: the unique index
    // keeps one open request; this one closes as a duplicate.
    if (decision.kind !== "open" || !isUniqueViolation(err)) throw err;
    decision = { kind: "duplicate", organizationId: decision.organizationId };
    await db
      .update(accessRequests)
      .set({ status: "duplicate", organizationId: decision.organizationId, ...confirmedAt, updatedAt: now })
      .where(and(eq(accessRequests.id, request.id), eq(accessRequests.status, request.fromStatus)));
  }

  if (decision.kind === "open" || decision.kind === "refused_recent") {
    await recordAudit({
      organizationId: decision.organizationId,
      actor: { userId: null, email: request.email },
      action: decision.kind === "open" ? "access_request.routed" : "access_request.closed_recent_rejection",
      resourceType: "access_request",
      resourceId: request.id,
      metadata: {
        requestId: request.id,
        via: request.via,
        ...(request.fromStatus === "held" ? { afterHold: true } : {}),
        ...(link ? { opportunityId: link.opportunityId, partnerId: link.partnerId } : {}),
      },
    });
  }
  if (decision.kind === "open") await releaseWaitingRequests(decision.organizationId, now);
  if (decision.kind === "held") {
    // Two environments claim one domain: a data error the platform admins
    // see under Platform admin → Organizations, held access requests.
    log.warn("[access-requests]", "request held: more than one environment owns the domain", { requestId: request.id, domain: request.emailDomain });
  }

  try {
    if (decision.kind === "unrouted") await sendAccessRequestUnroutedEmail(request.email);
    else if (decision.kind === "already_member") await sendAccessRequestAlreadyMemberEmail(request.email, link?.organizationName);
    else if (decision.kind === "refused_recent") await sendAccessRequestRejectedEmail({ to: request.email, reason: decision.reason, organizationName: link?.organizationName });
  } catch (err) {
    log.warn("[access-requests]", "outcome email failed", { requestId: request.id, decision: decision.kind, error: err instanceof Error ? err.message : String(err) });
  }
  return decision.kind;
}

/** Active environments whose email domains include `domain`. */
async function activeOwnersOf(domain: string): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: organizations.id, name: organizations.name })
    .from(organizations)
    .where(and(sql`${organizations.emailDomains} @> ARRAY[${domain}]::text[]`, isNull(organizations.disabledAt)));
}

/**
 * Design §4.2 — should the signed-in account menu offer "Request access
 * to my company"? Yes when the person's address is verified, its domain
 * is a company domain that at least one active environment lists, and
 * they are an active member of none of those environments.
 */
export async function canRequestCompanyAccess(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ email: users.email, emailVerified: users.emailVerified, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user?.email || !user.emailVerified || user.disabledAt) return false;
  const domain = domainOf(user.email.toLowerCase());
  if (!domain || isPublicEmailDomain(domain)) return false;
  const owners = await activeOwnersOf(domain);
  if (owners.length === 0) return false;
  const [member] = await db
    .select({ organizationId: memberships.organizationId })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        eq(memberships.status, "active"),
        inArray(
          memberships.organizationId,
          owners.map((o) => o.id),
        ),
      ),
    )
    .limit(1);
  return !member;
}

export type SignedInRequestResult = { ok: true; decision: RouteDecision["kind"] | "not_eligible" };

/**
 * Design §4.2 — the signed-in person asks to join their company. Their
 * address is already verified, so there is no confirmation step: the
 * request is written and routed at once, exactly as the confirmation
 * link routes it. The caller owns the auth gate and the rate limits; the
 * screen shows the same sentence whatever the decision.
 */
export async function submitSignedInAccessRequest(input: { userId: string; sourceIp: string }): Promise<SignedInRequestResult> {
  const [user] = await db
    .select({ email: users.email, name: users.name, emailVerified: users.emailVerified, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);
  if (!user?.email || !user.emailVerified || user.disabledAt) return { ok: true, decision: "not_eligible" };
  const email = user.email.trim().toLowerCase();
  const emailDomain = domainOf(email);
  if (!emailDomain || isPublicEmailDomain(emailDomain)) return { ok: true, decision: "not_eligible" };
  const now = new Date();
  const [row] = await db
    .insert(accessRequests)
    .values({
      email,
      emailDomain,
      name: (user.name ?? "").trim().slice(0, 120) || email,
      status: "unconfirmed",
      via: "signed_in",
      sourceIp: input.sourceIp.slice(0, 64),
      confirmedAt: now,
    })
    .returning({ id: accessRequests.id });
  const decision = await routeRequest({ id: row!.id, email, emailDomain, via: "signed_in", fromStatus: "unconfirmed" });
  return { ok: true, decision };
}

export type HeldRequestRow = {
  id: string;
  name: string;
  email: string;
  emailDomain: string;
  jobTitle: string;
  note: string;
  confirmedAt: Date | null;
  /** The active environments that list the domain today. */
  claimants: { id: string; name: string }[];
};

/**
 * Design §4.3 — requests held because more than one active environment
 * lists the domain. Platform admins only: the caller gates with
 * requireSuperadmin. A held request belongs to no environment, so the
 * rows carry no organization id.
 */
export async function listHeldAccessRequests(): Promise<HeldRequestRow[]> {
  const rows = await db
    .select({
      id: accessRequests.id,
      name: accessRequests.name,
      email: accessRequests.email,
      emailDomain: accessRequests.emailDomain,
      jobTitle: accessRequests.jobTitle,
      note: accessRequests.note,
      confirmedAt: accessRequests.confirmedAt,
    })
    .from(accessRequests)
    .where(and(eq(accessRequests.status, "held"), isNull(accessRequests.organizationId)))
    .orderBy(asc(accessRequests.confirmedAt))
    .limit(200);
  const byDomain = new Map<string, { id: string; name: string }[]>();
  for (const d of new Set(rows.map((r) => r.emailDomain))) byDomain.set(d, await activeOwnersOf(d));
  return rows.map((r) => ({ ...r, claimants: byDomain.get(r.emailDomain) ?? [] }));
}

export type HeldDecision = { ok: true; decision: RouteDecision["kind"] | "closed" } | { ok: false; error: string };

/**
 * A platform admin acts on a held request: `route` runs the routing again
 * (after the domains were fixed, it reaches the one owner's admins);
 * `close` ends it as unrouted and sends the person the "could not match"
 * email. The caller gates with requireSuperadmin and writes the
 * platform-level audit entry.
 */
export async function decideHeldAccessRequest(input: { requestId: string; action: "route" | "close" }): Promise<HeldDecision> {
  if (!/^[0-9a-f-]{36}$/i.test(input.requestId)) return { ok: false, error: "Request not found." };
  const [request] = await db
    .select({ id: accessRequests.id, email: accessRequests.email, emailDomain: accessRequests.emailDomain, via: accessRequests.via })
    .from(accessRequests)
    .where(and(eq(accessRequests.id, input.requestId), eq(accessRequests.status, "held"), isNull(accessRequests.organizationId)))
    .limit(1);
  if (!request) return { ok: false, error: "This request is no longer held. Refresh the page." };
  if (input.action === "route") {
    const decision = await routeRequest({ ...request, fromStatus: "held" });
    if (decision === "held") {
      return { ok: false, error: `More than one active environment still lists ${request.emailDomain}. Fix the domains on the tenant pages first.` };
    }
    return { ok: true, decision };
  }
  const now = new Date();
  const [closed] = await db
    .update(accessRequests)
    .set({ status: "unrouted", decidedAt: now, updatedAt: now })
    .where(and(eq(accessRequests.id, request.id), eq(accessRequests.status, "held"), isNull(accessRequests.organizationId)))
    .returning({ id: accessRequests.id });
  if (!closed) return { ok: false, error: "This request is no longer held. Refresh the page." };
  try {
    await sendAccessRequestUnroutedEmail(request.email);
  } catch (err) {
    log.warn("[access-requests]", "unrouted email failed", { requestId: request.id, error: err instanceof Error ? err.message : String(err) });
  }
  return { ok: true, decision: "closed" };
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}
