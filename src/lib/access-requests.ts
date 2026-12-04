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
 * Public and pre-tenant: a request belongs to no environment until it is
 * routed, so these take no session. Callers own rate limits and bot
 * checks. Phase 2b's admin side is in access-request-admin.ts; phase 2c
 * adds reminders and expiry.
 */
import "server-only";

import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, memberships, organizations, users, type AccessRequestStatus } from "@/db/schema";
import { releaseWaitingRequests } from "@/lib/access-request-admin";
import { decideRoute, ACCESS_REQUEST_LIMITS, type AccessRequestInput, type RouteDecision } from "@/lib/access-request-logic";
import { recordAudit } from "@/lib/audit-log";
import {
  sendAccessRequestAlreadyMemberEmail,
  sendAccessRequestConfirmEmail,
  sendAccessRequestRejectedEmail,
  sendAccessRequestUnroutedEmail,
} from "@/lib/email";
import { log } from "@/lib/log";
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
    .select({ id: accessRequests.id, email: accessRequests.email, emailDomain: accessRequests.emailDomain, status: accessRequests.status })
    .from(accessRequests)
    .where(eq(accessRequests.id, input.requestId))
    .limit(1);
  if (!request) return { ok: false };
  if (!(await consumeToken("access-request", request.id, input.token))) return { ok: false };
  if (request.status !== "unconfirmed") return { ok: true, decision: "already_confirmed" };

  // Routing (design §4.3): every active environment that lists the
  // domain, not the first one.
  const owners = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(and(sql`${organizations.emailDomains} @> ARRAY[${request.emailDomain}]::text[]`, isNull(organizations.disabledAt)));
  const organizationId = owners.length === 1 ? owners[0]!.id : null;

  let activeMember = false;
  let openRequestExists = false;
  let recentRejectionReason: string | null = null;
  if (organizationId) {
    const [member] = await db
      .select({ userId: memberships.userId })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.organizationId, organizationId), eq(users.email, request.email), eq(memberships.status, "active")))
      .limit(1);
    activeMember = !!member;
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
  const now = new Date();
  const status: AccessRequestStatus = decision.kind;
  const routedTo = "organizationId" in decision ? decision.organizationId : null;
  try {
    await db
      .update(accessRequests)
      .set({
        status,
        organizationId: routedTo,
        confirmedAt: now,
        // Reaches the admins when released below: at most 30 a day per
        // environment (design §4.4).
        routedAt: null,
        decisionReason: decision.kind === "refused_recent" ? decision.reason : "",
        decidedAt: decision.kind === "refused_recent" ? now : null,
        updatedAt: now,
      })
      .where(and(eq(accessRequests.id, request.id), eq(accessRequests.status, "unconfirmed")));
  } catch (err) {
    // Two confirmations racing into one environment: the unique index
    // keeps one open request; this one closes as a duplicate.
    if (decision.kind !== "open" || !isUniqueViolation(err)) throw err;
    decision = { kind: "duplicate", organizationId: decision.organizationId };
    await db
      .update(accessRequests)
      .set({ status: "duplicate", organizationId: decision.organizationId, confirmedAt: now, updatedAt: now })
      .where(and(eq(accessRequests.id, request.id), eq(accessRequests.status, "unconfirmed")));
  }

  if (decision.kind === "open" || decision.kind === "refused_recent") {
    await recordAudit({
      organizationId: decision.organizationId,
      actor: { userId: null, email: request.email },
      action: decision.kind === "open" ? "access_request.routed" : "access_request.closed_recent_rejection",
      resourceType: "access_request",
      resourceId: request.id,
      metadata: { requestId: request.id, via: "form" },
    });
  }
  if (decision.kind === "open") await releaseWaitingRequests(decision.organizationId, now);
  if (decision.kind === "held") {
    // Two environments claim one domain: a data error for the platform
    // admins (their screen for it arrives in phase 2b).
    log.warn("[access-requests]", "request held: more than one environment owns the domain", { requestId: request.id, domain: request.emailDomain });
  }

  try {
    if (decision.kind === "unrouted") await sendAccessRequestUnroutedEmail(request.email);
    else if (decision.kind === "already_member") await sendAccessRequestAlreadyMemberEmail(request.email);
    else if (decision.kind === "refused_recent") await sendAccessRequestRejectedEmail({ to: request.email, reason: decision.reason });
  } catch (err) {
    log.warn("[access-requests]", "outcome email failed", { requestId: request.id, decision: decision.kind, error: err instanceof Error ? err.message : String(err) });
  }
  return { ok: true, decision: decision.kind };
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}
