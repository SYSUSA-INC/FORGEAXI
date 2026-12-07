import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { accessRequests, companies, memberships, opportunities, opportunityPartners, organizations, users } from "@/db/schema";
import {
  PARTNER_LINK_LIMITS,
  partnerLinkRefusal,
  type AccessRequestInput,
  type PartnerLinkRefusal,
} from "@/lib/access-request-logic";
import { appBaseUrl } from "@/lib/app-url";
import { recordAudit } from "@/lib/audit-log";
import { sendAccessRequestConfirmEmail } from "@/lib/email";
import { log } from "@/lib/log";
import { isClosedStage } from "@/lib/opportunity-stage-map";
import { findPartnerGrant } from "@/lib/partner-users";
import { issueToken } from "@/lib/tokens";

/**
 * BL-ACCESS-REQUEST phase 4 (docs/design/BL-ACCESS-REQUEST.md §7.4) — a
 * partner user's colleague asks to join.
 *
 *   createPartnerRequestLink  — "Invite a colleague" in the Partner
 *                               workspace: a one-use link for this
 *                               opportunity and the maker's own partner
 *                               company, valid 14 days, at most 10 open per
 *                               opportunity per partner user. Only the
 *                               sha-256 of the link's token is kept.
 *   loadPartnerLink           — what the link's page may show: the
 *                               customer, the opportunity, the partner
 *                               company and who sent it, or why it no
 *                               longer works.
 *   submitPartnerLinkRequest  — the colleague's form uses the link once
 *                               and the row becomes an unconfirmed
 *                               request; the confirmation email follows,
 *                               exactly as the company form's.
 *   partnerRequestRefusal     — checked when the address is confirmed and
 *                               again when an admin approves: refused if
 *                               the opportunity is closed, the partner was
 *                               removed, or the maker lost access.
 *
 * The request is routed by the link (the customer's environment), never by
 * the address's domain. Callers own the auth gate (the workspace action
 * calls requirePartnerOpportunity) and the rate limits (the public route).
 */

export function hashLinkToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

type LinkScope = { organizationId: string; opportunityId: string; partnerId: string };

/** Open links this partner user made on this opportunity: unused and not expired. */
export async function countOpenPartnerLinks(i: LinkScope & { userId: string }, now: Date = new Date()): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(accessRequests)
    .where(
      and(
        eq(accessRequests.organizationId, i.organizationId),
        eq(accessRequests.opportunityId, i.opportunityId),
        eq(accessRequests.linkByUserId, i.userId),
        eq(accessRequests.status, "link"),
        gt(accessRequests.linkExpiresAt, now),
      ),
    );
  return Number(row?.n ?? 0);
}

export type CreatedLink = { ok: true; url: string; expiresAt: string; open: number } | { ok: false; error: string };

export async function createPartnerRequestLink(i: LinkScope & { actor: { userId: string; email: string } }): Promise<CreatedLink> {
  const now = new Date();
  const open = await countOpenPartnerLinks({ ...i, userId: i.actor.userId }, now);
  if (open >= PARTNER_LINK_LIMITS.openPerOpportunity) {
    return { ok: false, error: `You already have ${PARTNER_LINK_LIMITS.openPerOpportunity} unused links on this opportunity. Wait until one is used or expires.` };
  }
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + PARTNER_LINK_LIMITS.lifetimeDays * 86_400_000);
  const [row] = await db
    .insert(accessRequests)
    .values({
      email: "",
      emailDomain: "",
      name: "",
      status: "link",
      via: "partner_link",
      organizationId: i.organizationId,
      opportunityId: i.opportunityId,
      partnerId: i.partnerId,
      linkByUserId: i.actor.userId,
      linkTokenHash: hashLinkToken(token),
      linkExpiresAt: expiresAt,
    })
    .returning({ id: accessRequests.id });
  await recordAudit({
    organizationId: i.organizationId,
    actor: { userId: i.actor.userId, email: i.actor.email },
    action: "access_request.link_created",
    resourceType: "access_request",
    resourceId: row!.id,
    metadata: { requestId: row!.id, opportunityId: i.opportunityId, partnerId: i.partnerId, expiresAt: expiresAt.toISOString() },
  });
  return { ok: true, url: `${appBaseUrl()}/request-access/partner/${token}`, expiresAt: expiresAt.toISOString(), open: open + 1 };
}

type LinkRow = {
  id: string;
  status: string;
  organizationId: string | null;
  opportunityId: string | null;
  partnerId: string | null;
  linkByUserId: string | null;
  linkExpiresAt: Date | null;
};

/** The facts the refusal rules need, read for one link row. */
async function linkFacts(row: LinkRow) {
  const { organizationId, opportunityId, partnerId } = row;
  if (!organizationId || !opportunityId) return null;
  const [opp] = await db
    .select({ title: opportunities.title, stage: opportunities.stage, customerName: organizations.name })
    .from(opportunities)
    .innerJoin(organizations, eq(organizations.id, opportunities.organizationId))
    .where(and(eq(opportunities.id, opportunityId), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!opp) return null;
  const [partner] = partnerId
    ? await db
        .select({ companyName: companies.name })
        .from(opportunityPartners)
        .innerJoin(
          companies,
          and(eq(companies.id, opportunityPartners.companyId), eq(companies.organizationId, opportunityPartners.organizationId)),
        )
        .where(and(eq(opportunityPartners.id, partnerId), eq(opportunityPartners.organizationId, organizationId), eq(opportunityPartners.opportunityId, opportunityId)))
        .limit(1)
    : [];
  const [maker] = row.linkByUserId
    ? await db
        .select({ email: users.email, name: users.name })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(
          and(
            eq(memberships.userId, row.linkByUserId),
            eq(memberships.organizationId, organizationId),
            eq(memberships.role, "partner"),
            eq(memberships.status, "active"),
            isNull(users.disabledAt),
          ),
        )
        .limit(1)
    : [];
  const grant = row.linkByUserId && maker ? await findPartnerGrant(organizationId, opportunityId, { userId: row.linkByUserId, email: maker.email }) : null;
  return {
    customerName: opp.customerName,
    opportunityTitle: opp.title,
    companyName: partner?.companyName ?? "",
    makerName: maker?.name || maker?.email || "",
    facts: {
      status: row.status,
      linkExpiresAt: row.linkExpiresAt,
      opportunityClosed: isClosedStage(opp.stage),
      partnerPresent: !!partner,
      makerHasAccess: !!grant && grant.partnerId === partnerId,
    },
  };
}

export type PartnerLinkView =
  | { ok: true; requestId: string; organizationId: string; customerName: string; opportunityTitle: string; companyName: string; makerName: string }
  | { ok: false; refusal: PartnerLinkRefusal | "unknown" };

const LINK_COLUMNS = {
  id: accessRequests.id,
  status: accessRequests.status,
  organizationId: accessRequests.organizationId,
  opportunityId: accessRequests.opportunityId,
  partnerId: accessRequests.partnerId,
  linkByUserId: accessRequests.linkByUserId,
  linkExpiresAt: accessRequests.linkExpiresAt,
};

/** What the link's page shows. Anyone holding the link was sent it on purpose, so it names the customer and the opportunity. */
export async function loadPartnerLink(token: string): Promise<PartnerLinkView> {
  if (!token || token.length > 128) return { ok: false, refusal: "unknown" };
  const [row] = await db
    .select(LINK_COLUMNS)
    // isolation: public partner link: the hashed token is the credential, and the organization comes from the row
    .from(accessRequests)
    .where(and(eq(accessRequests.linkTokenHash, hashLinkToken(token)), eq(accessRequests.via, "partner_link")))
    .limit(1);
  if (!row) return { ok: false, refusal: "unknown" };
  const found = await linkFacts(row);
  if (!found) return { ok: false, refusal: "unknown" };
  const refusal = partnerLinkRefusal(found.facts, new Date(), "open_link");
  if (refusal) return { ok: false, refusal };
  return {
    ok: true,
    requestId: row.id,
    organizationId: row.organizationId!,
    customerName: found.customerName,
    opportunityTitle: found.opportunityTitle,
    companyName: found.companyName,
    makerName: found.makerName,
  };
}

/**
 * Why a request made from a link can no longer go ahead, or null. Read
 * when the address is confirmed and again when an admin approves.
 */
export async function partnerRequestRefusal(requestId: string, organizationId: string): Promise<PartnerLinkRefusal | "unknown" | null> {
  const [row] = await db
    .select(LINK_COLUMNS)
    .from(accessRequests)
    .where(and(eq(accessRequests.id, requestId), eq(accessRequests.organizationId, organizationId), eq(accessRequests.via, "partner_link")))
    .limit(1);
  if (!row) return "unknown";
  const found = await linkFacts(row);
  if (!found) return "unknown";
  return partnerLinkRefusal(found.facts, new Date(), "request");
}

export type SubmitLinkResult = { ok: true; customerName: string } | { ok: false; refusal: PartnerLinkRefusal | "unknown" };

/** The colleague's form: uses the link once, then sends the confirmation email. */
export async function submitPartnerLinkRequest(input: { token: string; value: AccessRequestInput; sourceIp: string }): Promise<SubmitLinkResult> {
  const link = await loadPartnerLink(input.token);
  if (!link.ok) return link;
  const { value } = input;
  const now = new Date();
  const [row] = await db
    .update(accessRequests)
    .set({
      email: value.email,
      emailDomain: value.emailDomain,
      name: value.name,
      jobTitle: value.jobTitle,
      note: value.note,
      status: "unconfirmed",
      linkUsedAt: now,
      sourceIp: input.sourceIp.slice(0, 64),
      updatedAt: now,
    })
    // One use: only the update that finds the link unused wins.
    .where(
      and(
        eq(accessRequests.id, link.requestId),
        eq(accessRequests.organizationId, link.organizationId),
        eq(accessRequests.status, "link"),
        isNull(accessRequests.linkUsedAt),
      ),
    )
    .returning({ id: accessRequests.id });
  if (!row) return { ok: false, refusal: "used" };
  const token = await issueToken("access-request", row.id);
  try {
    await sendAccessRequestConfirmEmail({ to: value.email, requestId: row.id, token, organizationName: link.customerName });
  } catch (err) {
    log.warn("[partner-request-links]", "confirmation email failed", { requestId: row.id, error: err instanceof Error ? err.message : String(err) });
  }
  return { ok: true, customerName: link.customerName };
}

/** Run by the jobs cron: unused links past their 14 days close as expired. Nothing is emailed; nobody asked yet. */
export async function expireUnusedPartnerLinks(now: Date = new Date()): Promise<number> {
  const rows = await db
    .update(accessRequests)
    .set({ status: "expired", decidedAt: now, updatedAt: now })
    .where(and(eq(accessRequests.status, "link"), lte(accessRequests.linkExpiresAt, now)))
    .returning({ id: accessRequests.id });
  return rows.length;
}
