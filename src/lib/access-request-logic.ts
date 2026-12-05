/**
 * BL-ACCESS-REQUEST phase 2a — what a Request access submission must
 * look like, and how a confirmed request is routed
 * (docs/design/BL-ACCESS-REQUEST.md §4). No I/O; tested in
 * tests/ai/access-request-logic.test.ts.
 *
 * Decision 5 ("Same reply always"): nothing here may depend on whether a
 * company uses ForgeAXI. The checks below look only at what was typed.
 */

import { isDisposableEmailDomain, validatePersonName } from "@/lib/account-hygiene-logic";
import { domainOf, isPublicEmailDomain } from "@/lib/email-domain";

export const ACCESS_REQUEST_LIMITS = {
  titleMax: 80,
  noteMax: 500,
  /** Requests an IP may send in an hour (design §4.4). */
  perIpPerHour: 5,
  /** Requests a day one address may send. */
  perEmailPerDay: 3,
  /** A rejected person asking the same environment again within this is closed automatically. */
  recentRejectionDays: 30,
  /** Phase 2b: new requests a day that reach one environment's admins; the rest wait for the next day. */
  perEnvironmentPerDay: 30,
  /** Phase 2b: the reason an admin gives for a rejection (the person reads it). */
  reasonMax: 500,
  /** Days an open request waits before it expires (phase 2c closes it). */
  expiryDays: 14,
  /** Phase 2c: days after reaching the admins that one reminder goes out. */
  reminderDays: 3,
  /** Phase 2c: unconfirmed and unrouted requests (no environment) are deleted after this many days. */
  pruneDays: 90,
  /** Phase 2c: requests reminded or expired per cron tick, each. */
  sweepBatch: 100,
} as const;

/** Roles an admin may give when approving a request: the invite form's list. */
export const ACCESS_REQUEST_ROLES = ["admin", "capture", "proposal", "author", "reviewer", "pricing", "viewer"] as const;
export type AccessRequestRole = (typeof ACCESS_REQUEST_ROLES)[number];

export function isAccessRequestRole(v: unknown): v is AccessRequestRole {
  return typeof v === "string" && (ACCESS_REQUEST_ROLES as readonly string[]).includes(v);
}

/** A rejection's reason, trimmed; an error when empty or too long. */
export function validateRejectionReason(raw: unknown): { ok: true; reason: string } | { ok: false; error: string } {
  const reason = typeof raw === "string" ? raw.trim() : "";
  if (!reason) return { ok: false, error: "Give a reason. The person reads it." };
  if (reason.length > ACCESS_REQUEST_LIMITS.reasonMax) return { ok: false, error: `Keep the reason to ${ACCESS_REQUEST_LIMITS.reasonMax} characters.` };
  return { ok: true, reason };
}

/** Start of the UTC day `now` falls in: the per-environment daily count starts here. */
export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** When an open request expires: `expiryDays` after it reached the admins. */
export function accessRequestExpiresAt(routedAt: Date): Date {
  return new Date(routedAt.getTime() + ACCESS_REQUEST_LIMITS.expiryDays * 86_400_000);
}

/** The one sentence the form shows after any submission (decision 5). */
export const ACCESS_REQUEST_SENT_MESSAGE =
  "Check your email. We sent a link to confirm the address. If your company uses ForgeAXI, its admin will get your request once you confirm, and you will hear back by email.";

/** The one sentence the confirmation page shows after any confirmation. */
export const ACCESS_REQUEST_CONFIRMED_MESSAGE =
  "Thank you, your address is confirmed. If your company uses ForgeAXI, its admin has your request. We will email you when it is decided.";

export type AccessRequestInput = {
  name: string;
  email: string;
  emailDomain: string;
  jobTitle: string;
  note: string;
};

export type AccessRequestField = "name" | "email" | "jobTitle" | "note";

function cleanLine(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Validate a submission; the first problem wins, with its field. A
 * personal or throwaway mailbox is refused here, from the address alone:
 * no company can be matched to it, and saying so tells nobody which
 * companies use ForgeAXI.
 */
export function validateAccessRequest(
  raw: unknown,
  opts: { allowPublicMailbox?: boolean } = {},
):
  | { ok: true; value: AccessRequestInput }
  | { ok: false; field: AccessRequestField; error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const email = typeof r.email === "string" ? r.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, field: "email", error: "Enter a valid email address." };
  }
  const emailDomain = domainOf(email);
  if (!emailDomain) return { ok: false, field: "email", error: "Enter a valid email address." };
  // A partner colleague's request goes by the link, not the domain (phase 4): a public mailbox is fine there.
  if (isDisposableEmailDomain(emailDomain) || (isPublicEmailDomain(emailDomain) && !opts.allowPublicMailbox)) {
    return {
      ok: false,
      field: "email",
      error: "Use your work email. Requests go to your company's admin by the address's domain, so a personal mailbox such as Gmail or Outlook can't be matched.",
    };
  }

  const name = validatePersonName(r.name);
  if (!name.ok) return { ok: false, field: "name", error: name.error };

  const jobTitle = cleanLine(r.jobTitle, ACCESS_REQUEST_LIMITS.titleMax + 1);
  if (jobTitle.length > ACCESS_REQUEST_LIMITS.titleMax) {
    return { ok: false, field: "jobTitle", error: `Job title: ${ACCESS_REQUEST_LIMITS.titleMax} characters at most.` };
  }

  const note = typeof r.note === "string" ? r.note.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim() : "";
  if (note.length > ACCESS_REQUEST_LIMITS.noteMax) {
    return { ok: false, field: "note", error: `Note: ${ACCESS_REQUEST_LIMITS.noteMax} characters at most.` };
  }

  return { ok: true, value: { name: name.name, email, emailDomain, jobTitle, note } };
}

/** What routing found for a confirmed request's domain (design §4.3). */
export type RouteFacts = {
  /** Active environments that list the domain. */
  owners: string[];
  /** The person is an active member of the single owner. */
  activeMember: boolean;
  /** An open request from this address to the single owner already exists. */
  openRequestExists: boolean;
  /** The single owner rejected this address within the last 30 days: its reason. */
  recentRejectionReason: string | null;
};

export type RouteDecision =
  | { kind: "unrouted" }
  | { kind: "held" }
  | { kind: "already_member"; organizationId: string }
  | { kind: "duplicate"; organizationId: string }
  | { kind: "refused_recent"; organizationId: string; reason: string }
  | { kind: "open"; organizationId: string };

/** Route a confirmed request from the facts found for its domain. */
export function decideRoute(facts: RouteFacts): RouteDecision {
  if (facts.owners.length === 0) return { kind: "unrouted" };
  if (facts.owners.length > 1) return { kind: "held" };
  const organizationId = facts.owners[0]!;
  if (facts.activeMember) return { kind: "already_member", organizationId };
  if (facts.openRequestExists) return { kind: "duplicate", organizationId };
  if (facts.recentRejectionReason !== null) return { kind: "refused_recent", organizationId, reason: facts.recentRejectionReason };
  return { kind: "open", organizationId };
}

/**
 * BL-ACCESS-REQUEST phase 4 (design §7.4) — a partner user's colleague
 * request link: one use, 14 days, at most 10 open per opportunity per
 * partner user.
 */
export const PARTNER_LINK_LIMITS = { lifetimeDays: 14, openPerOpportunity: 10 } as const;

export type PartnerLinkFacts = {
  /** The row's status: 'link' until the colleague's form uses it. */
  status: string;
  linkExpiresAt: Date | null;
  /** The opportunity is decided (won, lost or no bid). */
  opportunityClosed: boolean;
  /** The partner company is still on the opportunity. */
  partnerPresent: boolean;
  /** Whoever made the link still has an active partner grant there. */
  makerHasAccess: boolean;
};

export type PartnerLinkRefusal = "used" | "expired" | "closed" | "partner_removed" | "maker_lost_access";

/** Why a link (or a request made from one) can no longer go ahead; null when it can. */
export function partnerLinkRefusal(f: PartnerLinkFacts, now: Date, stage: "open_link" | "request"): PartnerLinkRefusal | null {
  if (stage === "open_link") {
    if (f.status !== "link") return "used";
    if (!f.linkExpiresAt || f.linkExpiresAt.getTime() <= now.getTime()) return "expired";
  }
  if (f.opportunityClosed) return "closed";
  if (!f.partnerPresent) return "partner_removed";
  if (!f.makerHasAccess) return "maker_lost_access";
  return null;
}

/** What the person (or the admin) is told for each refusal. */
export const PARTNER_LINK_REFUSAL_TEXT: Record<PartnerLinkRefusal, string> = {
  used: "This link was already used. Ask the colleague who sent it for a new one.",
  expired: "This link has expired. Ask the colleague who sent it for a new one.",
  closed: "The opportunity this link was for is closed, so it no longer takes requests.",
  partner_removed: "Your company is no longer a partner on this opportunity, so the link no longer works.",
  maker_lost_access: "The colleague who sent this link no longer has access to the opportunity, so the link no longer works.",
};

/** The sentence the colleague's form shows once it is sent. */
export function partnerRequestSentMessage(customerName: string): string {
  return `Check your email. We sent a link to confirm the address. Once you confirm, ${customerName}'s admins get your request, and you will hear back by email.`;
}
