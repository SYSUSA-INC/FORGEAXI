/**
 * BL-ACCESS-REQUEST phase 2b — the admins' side of a request
 * (docs/design/BL-ACCESS-REQUEST.md §4.4, §5.1 to §5.3).
 *
 *   releaseWaitingRequests — moves open requests to the admins, at most
 *                            30 a day per environment; the rest wait for
 *                            the next day ("N more waiting"). Each one
 *                            released sends every active admin an inbox
 *                            item and one email ("Review in ForgeAXI",
 *                            no approve or reject buttons).
 *   listAccessRequests     — the Requests tab: what reached the admins,
 *                            and how many wait.
 *   claimAccessRequest     — the first decision wins: an open request
 *                            becomes approved or rejected in one update;
 *                            the second admin learns who decided.
 *   releaseClaim           — undoes an approval whose membership or
 *                            invitation could not be made.
 *
 * Every function takes the environment from its caller, which owns the
 * auth gate (the Users page and its actions call requireOrgAdmin; the
 * confirmation link passes the environment the request routed to).
 */
import "server-only";

import { and, asc, count, eq, gte, inArray, isNotNull, isNull, lt, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { accessRequests, companies, memberships, notifications, opportunities, opportunityPartners, organizations, users, type AccessRequestVia } from "@/db/schema";
import { ACCESS_REQUEST_LIMITS, startOfUtcDay } from "@/lib/access-request-logic";
import { recordAudit } from "@/lib/audit-log";
import { appBaseUrl } from "@/lib/app-url";
import { emailShell, sendAccessRequestExpiredEmail, sendEmailTracked } from "@/lib/email";
import { log } from "@/lib/log";
import { escapeHtml } from "@/lib/notification-email";
import { expireUnusedPartnerLinks } from "@/lib/partner-request-links";

export const ACCESS_REQUESTS_LINK = "/users?tab=requests";

export type AccessRequestRow = {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  note: string;
  via: AccessRequestVia;
  routedAt: Date;
  /** Phase 4: a partner colleague's request — the company, the opportunity and whose link. */
  partner: { company: string; opportunity: string; linkBy: string } | null;
};

const linkMaker = alias(users, "link_maker");

/**
 * Release waiting requests up to today's allowance and notify the
 * admins of each. Returns how many were released. Safe to call twice at
 * once: a row is released only by the update that finds it waiting.
 */
export async function releaseWaitingRequests(organizationId: string, now: Date = new Date()): Promise<number> {
  const [today] = await db
    .select({ n: count() })
    .from(accessRequests)
    .where(and(eq(accessRequests.organizationId, organizationId), gte(accessRequests.routedAt, startOfUtcDay(now))));
  const room = ACCESS_REQUEST_LIMITS.perEnvironmentPerDay - Number(today?.n ?? 0);
  if (room <= 0) return 0;
  const waiting = await db
    .select({ id: accessRequests.id })
    .from(accessRequests)
    .where(and(eq(accessRequests.organizationId, organizationId), eq(accessRequests.status, "open"), isNull(accessRequests.routedAt)))
    .orderBy(asc(accessRequests.confirmedAt))
    .limit(room);
  let released = 0;
  for (const w of waiting) {
    const [row] = await db
      .update(accessRequests)
      .set({ routedAt: now, updatedAt: now })
      .where(
        and(
          eq(accessRequests.id, w.id),
          eq(accessRequests.organizationId, organizationId),
          eq(accessRequests.status, "open"),
          isNull(accessRequests.routedAt),
        ),
      )
      .returning({ id: accessRequests.id, name: accessRequests.name, email: accessRequests.email });
    if (!row) continue;
    released += 1;
    await notifyAdmins(organizationId, row);
  }
  return released;
}

/**
 * One inbox item and one email per active admin of the environment. A
 * reminder (phase 2c) is a new inbox item, so it comes back to the top.
 */
async function notifyAdmins(organizationId: string, request: { id: string; name: string; email: string }, reminder = false): Promise<void> {
  try {
    const admins = await db
      .select({ userId: users.id, email: users.email })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.organizationId, organizationId), eq(memberships.role, "admin"), eq(memberships.status, "active")));
    if (admins.length === 0) return;
    const [org] = await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1);
    const orgName = org?.name || "your company";
    const subject = reminder ? `Reminder: access request from ${request.name}` : `Access request: ${request.name}`;
    const body = reminder
      ? `${request.name} (${request.email}) is still waiting to join ${orgName} on ForgeAXI. Approve or reject it on the Users page; undecided requests expire ${ACCESS_REQUEST_LIMITS.expiryDays} days after they arrive.`
      : `${request.name} (${request.email}) asked to join ${orgName} on ForgeAXI. Approve or reject it on the Users page.`;
    const link = `${appBaseUrl()}${ACCESS_REQUESTS_LINK}`;
    for (const admin of admins) {
      const [notice] = await db
        .insert(notifications)
        .values({ organizationId, recipientUserId: admin.userId, kind: "access_request", subject, body, linkPath: ACCESS_REQUESTS_LINK })
        .returning({ id: notifications.id });
      if (!admin.email) continue;
      try {
        // The email carries no decision: a forwarded copy cannot approve anything (design §5.1).
        const sent = await sendEmailTracked({
          to: admin.email,
          subject,
          html: emailShell(
            reminder ? "A request is still waiting" : "Someone asked for access",
            `<p style="margin:0 0 16px 0;">${escapeHtml(body)}</p><p style="margin:0;"><a href="${escapeHtml(link)}">Review in ForgeAXI</a></p>`,
          ),
          text: `${body}\n\nReview in ForgeAXI: ${link}`,
        });
        if (notice && !sent.stubbed) {
          await db.update(notifications).set({ emailSentAt: new Date() }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, organizationId)));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (notice) {
          await db.update(notifications).set({ emailError: message.slice(0, 500) }).where(and(eq(notifications.id, notice.id), eq(notifications.organizationId, organizationId)));
        }
        log.warn("[access-request-admin]", "admin email failed", { organizationId, requestId: request.id, error: message });
      }
    }
  } catch (err) {
    // The request is open either way; the tab shows it.
    log.warn("[access-request-admin]", "admin notification failed", { organizationId, requestId: request.id, error: err instanceof Error ? err.message : String(err) });
  }
}

/** The Requests tab: open requests that reached the admins, oldest first, and how many wait. */
export async function listAccessRequests(organizationId: string): Promise<{ requests: AccessRequestRow[]; waiting: number }> {
  const [rows, [waiting]] = await Promise.all([
    db
      .select({
        id: accessRequests.id,
        name: accessRequests.name,
        email: accessRequests.email,
        jobTitle: accessRequests.jobTitle,
        note: accessRequests.note,
        via: accessRequests.via,
        routedAt: accessRequests.routedAt,
        opportunityTitle: opportunities.title,
        companyName: companies.name,
        linkByName: linkMaker.name,
        linkByEmail: linkMaker.email,
      })
      .from(accessRequests)
      .leftJoin(opportunities, and(eq(opportunities.id, accessRequests.opportunityId), eq(opportunities.organizationId, organizationId)))
      .leftJoin(opportunityPartners, and(eq(opportunityPartners.id, accessRequests.partnerId), eq(opportunityPartners.organizationId, organizationId)))
      .leftJoin(
        companies,
        and(eq(companies.id, opportunityPartners.companyId), eq(companies.organizationId, opportunityPartners.organizationId)),
      )
      .leftJoin(linkMaker, eq(linkMaker.id, accessRequests.linkByUserId))
      .where(and(eq(accessRequests.organizationId, organizationId), eq(accessRequests.status, "open"), isNotNull(accessRequests.routedAt)))
      .orderBy(asc(accessRequests.routedAt)),
    db
      .select({ n: count() })
      .from(accessRequests)
      .where(and(eq(accessRequests.organizationId, organizationId), eq(accessRequests.status, "open"), isNull(accessRequests.routedAt))),
  ]);
  return {
    requests: rows.map(({ opportunityTitle, companyName, linkByName, linkByEmail, ...r }) => ({
      ...r,
      routedAt: r.routedAt!,
      partner:
        r.via === "partner_link"
          ? { company: companyName ?? "a partner no longer on the opportunity", opportunity: opportunityTitle ?? "", linkBy: linkByName || linkByEmail || "a former partner user" }
          : null,
    })),
    waiting: Number(waiting?.n ?? 0),
  };
}

export type ClaimedRequest = {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  via: AccessRequestVia;
  opportunityId: string | null;
  partnerId: string | null;
  linkByUserId: string | null;
};
export type ClaimResult = { ok: true; request: ClaimedRequest } | { ok: false; error: string };

/**
 * Decide an open request in one update, so two admins acting at once
 * cannot both decide it (design §5.2). The loser is told who decided.
 */
export async function claimAccessRequest(input: {
  organizationId: string;
  requestId: string;
  decision: "approved" | "rejected";
  decidedByUserId: string;
  reason?: string;
}): Promise<ClaimResult> {
  const now = new Date();
  const [row] = await db
    .update(accessRequests)
    .set({
      status: input.decision,
      decidedAt: now,
      decidedByUserId: input.decidedByUserId,
      decisionReason: input.reason ?? "",
      updatedAt: now,
    })
    .where(
      and(
        eq(accessRequests.id, input.requestId),
        eq(accessRequests.organizationId, input.organizationId),
        eq(accessRequests.status, "open"),
        isNotNull(accessRequests.routedAt),
      ),
    )
    .returning({
      id: accessRequests.id,
      name: accessRequests.name,
      email: accessRequests.email,
      jobTitle: accessRequests.jobTitle,
      via: accessRequests.via,
      opportunityId: accessRequests.opportunityId,
      partnerId: accessRequests.partnerId,
      linkByUserId: accessRequests.linkByUserId,
    });
  if (row) return { ok: true, request: row };

  const [current] = await db
    .select({ status: accessRequests.status, decidedByName: users.name, decidedByEmail: users.email })
    .from(accessRequests)
    .leftJoin(users, eq(users.id, accessRequests.decidedByUserId))
    .where(and(eq(accessRequests.id, input.requestId), eq(accessRequests.organizationId, input.organizationId)))
    .limit(1);
  if (!current) return { ok: false, error: "Request not found." };
  const who = current.decidedByName || current.decidedByEmail;
  if ((current.status === "approved" || current.status === "rejected") && who) return { ok: false, error: `Already decided by ${who}.` };
  return { ok: false, error: "This request is no longer open." };
}

/** Put a claimed approval back to open when its membership or invitation failed. */
export async function releaseClaim(input: { organizationId: string; requestId: string; decidedByUserId: string }): Promise<void> {
  await db
    .update(accessRequests)
    .set({ status: "open", decidedAt: null, decidedByUserId: null, decisionReason: "", updatedAt: new Date() })
    .where(
      and(
        eq(accessRequests.id, input.requestId),
        eq(accessRequests.organizationId, input.organizationId),
        eq(accessRequests.status, "approved"),
        eq(accessRequests.decidedByUserId, input.decidedByUserId),
      ),
    );
}

export type AccessRequestSweep = { released: number; reminded: number; expired: number; pruned: number; linksExpired: number };

/**
 * BL-ACCESS-REQUEST phase 2c (design §5.4), run by the jobs cron:
 *  - releases requests that waited for a new day's allowance, in every
 *    environment that has some (otherwise only an admin opening the
 *    Users page releases them);
 *  - reminds: an open request 3 days after it reached the admins gets
 *    one reminder, a new inbox item and one email per admin
 *    (`reminded_at`, set once);
 *  - expires: 14 days after it reached the admins an open request closes
 *    as `expired`, the person is emailed "Your request expired. You can
 *    ask again." and `access_request.expired` is audited in the
 *    environment;
 *  - prunes: unconfirmed and unrouted requests (no environment) older
 *    than 90 days are deleted;
 *  - closes partner colleague links (phase 4) unused after 14 days.
 * Cross-environment by design (a cron has no session): every write is
 * keyed on the request id and its status, and carries the request's own
 * environment.
 */
export async function sweepAccessRequests(now: Date = new Date()): Promise<AccessRequestSweep> {
  const DAY = 86_400_000;
  const L = ACCESS_REQUEST_LIMITS;
  const result: AccessRequestSweep = { released: 0, reminded: 0, expired: 0, pruned: 0, linksExpired: 0 };

  const waitingIn = await db
    .selectDistinct({ organizationId: accessRequests.organizationId })
    .from(accessRequests)
    .where(and(eq(accessRequests.status, "open"), isNull(accessRequests.routedAt), isNotNull(accessRequests.organizationId)))
    .limit(L.sweepBatch);
  for (const w of waitingIn) {
    if (w.organizationId) result.released += await releaseWaitingRequests(w.organizationId, now);
  }

  // Expire first: a request past 14 days gets no reminder on the way out.
  const due = await db
    .select({ id: accessRequests.id, organizationId: accessRequests.organizationId, email: accessRequests.email, via: accessRequests.via, orgName: organizations.name })
    .from(accessRequests)
    .leftJoin(organizations, eq(organizations.id, accessRequests.organizationId))
    .where(and(eq(accessRequests.status, "open"), lte(accessRequests.routedAt, new Date(now.getTime() - L.expiryDays * DAY))))
    .orderBy(asc(accessRequests.routedAt))
    .limit(L.sweepBatch);
  for (const r of due) {
    if (!r.organizationId) continue;
    const [closed] = await db
      .update(accessRequests)
      .set({ status: "expired", decidedAt: now, updatedAt: now })
      .where(and(eq(accessRequests.id, r.id), eq(accessRequests.organizationId, r.organizationId), eq(accessRequests.status, "open")))
      .returning({ id: accessRequests.id });
    if (!closed) continue;
    result.expired += 1;
    await recordAudit({
      organizationId: r.organizationId,
      actor: { userId: null, email: "system" },
      action: "access_request.expired",
      resourceType: "access_request",
      resourceId: r.id,
      metadata: { requestId: r.id, requester: r.email, afterDays: L.expiryDays },
    });
    try {
      await sendAccessRequestExpiredEmail(r.email, r.via === "partner_link" ? (r.orgName ?? undefined) : undefined);
    } catch (err) {
      log.warn("[access-request-admin]", "expiry email failed", { requestId: r.id, error: err instanceof Error ? err.message : String(err) });
    }
  }

  const remind = await db
    .select({ id: accessRequests.id, organizationId: accessRequests.organizationId })
    .from(accessRequests)
    .where(
      and(
        eq(accessRequests.status, "open"),
        isNull(accessRequests.remindedAt),
        lte(accessRequests.routedAt, new Date(now.getTime() - L.reminderDays * DAY)),
      ),
    )
    .orderBy(asc(accessRequests.routedAt))
    .limit(L.sweepBatch);
  for (const r of remind) {
    if (!r.organizationId) continue;
    const [row] = await db
      .update(accessRequests)
      .set({ remindedAt: now, updatedAt: now })
      .where(
        and(
          eq(accessRequests.id, r.id),
          eq(accessRequests.organizationId, r.organizationId),
          eq(accessRequests.status, "open"),
          isNull(accessRequests.remindedAt),
        ),
      )
      .returning({ id: accessRequests.id, name: accessRequests.name, email: accessRequests.email });
    if (!row) continue;
    result.reminded += 1;
    await notifyAdmins(r.organizationId, row, true);
  }

  const stale = await db
    .delete(accessRequests)
    .where(
      and(
        isNull(accessRequests.organizationId),
        inArray(accessRequests.status, ["unconfirmed", "unrouted"]),
        lt(accessRequests.createdAt, new Date(now.getTime() - L.pruneDays * DAY)),
      ),
    )
    .returning({ id: accessRequests.id });
  result.pruned = stale.length;
  // Phase 4: partner colleague links nobody used within 14 days.
  result.linksExpired = await expireUnusedPartnerLinks(now);
  return result;
}
