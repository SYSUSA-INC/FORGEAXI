"use server";

/**
 * BL-ACCESS-REQUEST phase 2b — Approve and Reject on the Users page's
 * Requests tab (docs/design/BL-ACCESS-REQUEST.md §5.2, §5.3). The first
 * decision wins; every decision is audited in this environment, a
 * rejection with the admin's reason (convention 16).
 */
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { memberships, organizations, users } from "@/db/schema";
import { requireAuth, requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import { claimAccessRequest, releaseClaim } from "@/lib/access-request-admin";
import { isAccessRequestRole, validateRejectionReason, type PartnerLinkRefusal } from "@/lib/access-request-logic";
import { recordAudit } from "@/lib/audit-log";
import { sendAccessRequestApprovedEmail, sendAccessRequestRejectedEmail } from "@/lib/email";
import { log } from "@/lib/log";
import { partnerRequestRefusal } from "@/lib/partner-request-links";
import { grantColleagueRequest } from "@/lib/partner-users";
import { enforceSeatsQuota, QuotaExceededError } from "@/lib/subscription-gates";
import { inviteUserAction } from "./actions";

/** Phase 4: why an admin cannot approve a partner colleague's request (they can still reject it). */
const PARTNER_APPROVE_REFUSAL: Record<PartnerLinkRefusal | "unknown", string> = {
  closed: "The opportunity is closed, so this partner request can't be approved. Reject it with a reason instead.",
  partner_removed: "That partner is no longer on the opportunity. Reject the request with a reason instead.",
  maker_lost_access: "The partner user whose link this came from no longer has access to the opportunity. Reject the request with a reason instead.",
  used: "This request can no longer be approved.",
  expired: "This request can no longer be approved.",
  unknown: "This request can no longer be approved.",
};

type DecideResult = { ok: true; outcome: "member" | "invited" | "rejected"; emailSent: boolean } | { ok: false; error: string };

/**
 * Approve with a role. Someone who already has a ForgeAXI sign-in gets a
 * membership at once and a "You now have access" email; anyone else gets
 * the normal invitation.
 */
export async function approveAccessRequestAction(input: { requestId: string; role: string; attestUsPerson?: boolean }): Promise<DecideResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  await requireOrgAdmin(organizationId);

  if (!isAccessRequestRole(input.role)) return { ok: false, error: "Pick a valid role." };
  const role = input.role;
  const [org] = await db
    .select({ name: organizations.name, itarRestricted: organizations.itarRestricted })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!org) return { ok: false, error: "Workspace not found." };
  if (org.itarRestricted && !input.attestUsPerson) {
    return { ok: false, error: "This workspace is ITAR-restricted. Confirm the person is a US person before approving." };
  }
  const attestUsPerson = !!input.attestUsPerson;

  const claim = await claimAccessRequest({ organizationId, requestId: input.requestId, decision: "approved", decidedByUserId: actor.id });
  if (!claim.ok) return claim;
  const request = claim.request;
  const undo = () => releaseClaim({ organizationId, requestId: request.id, decidedByUserId: actor.id });

  let outcome: "member" | "invited";
  let emailSent = false;
  let givenRole: string = role;
  if (request.via === "partner_link") {
    // Phase 4 (design §7.4): the Partner role and the grant for the link's opportunity, never a team role.
    const refusal = await partnerRequestRefusal(request.id, organizationId);
    if (refusal || !request.opportunityId || !request.partnerId) {
      await undo();
      return { ok: false, error: PARTNER_APPROVE_REFUSAL[refusal ?? "unknown"] };
    }
    const granted = await grantColleagueRequest({
      organizationId,
      opportunityId: request.opportunityId,
      partnerId: request.partnerId,
      email: request.email,
      name: request.name,
      requestedByUserId: request.linkByUserId,
      actor: { userId: actor.id, email: actor.email, name: actor.name },
      attestUsPerson,
    });
    if (!granted.ok) {
      await undo();
      return granted;
    }
    givenRole = "partner";
    outcome = granted.how === "invited" ? "invited" : "member";
    emailSent = !!granted.emailSent;
    if (outcome === "member") {
      try {
        await sendAccessRequestApprovedEmail({ to: request.email, organizationName: org.name });
        emailSent = true;
      } catch (err) {
        log.warn("[approveAccessRequestAction]", "approved email failed", { requestId: request.id, error: err instanceof Error ? err.message : String(err) });
      }
    }
  } else {
    const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, request.email)).limit(1);
    if (existingUser) {
      const [membership] = await db
        .select({ status: memberships.status })
        .from(memberships)
        .where(and(eq(memberships.organizationId, organizationId), eq(memberships.userId, existingUser.id)))
        .limit(1);
      if (membership && membership.status !== "active") {
        await undo();
        return { ok: false, error: "This person's access here is turned off. Turn it back on in the Members list instead." };
      }
      if (!membership) {
        try {
          await enforceSeatsQuota(organizationId);
        } catch (err) {
          await undo();
          if (err instanceof QuotaExceededError) return { ok: false, error: err.message };
          throw err;
        }
        await db.insert(memberships).values({
          userId: existingUser.id,
          organizationId,
          role,
          status: "active",
          title: request.jobTitle || null,
          usPersonAttested: attestUsPerson,
          usPersonAttestedAt: attestUsPerson ? new Date() : null,
        });
      }
      outcome = "member";
      try {
        await sendAccessRequestApprovedEmail({ to: request.email, organizationName: org.name });
        emailSent = true;
      } catch (err) {
        log.warn("[approveAccessRequestAction]", "approved email failed", { requestId: request.id, error: err instanceof Error ? err.message : String(err) });
      }
    } else {
      // The normal invitation: the person sets a password and the second
      // step exactly as an invited person does (design §5.2).
      const invite = await inviteUserAction({ email: request.email, role, title: request.jobTitle || null, attestUsPerson });
      if (!invite.ok) {
        await undo();
        return { ok: false, error: invite.error };
      }
      outcome = "invited";
      emailSent = invite.emailSent;
    }
  }

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "access_request.approved",
    resourceType: "access_request",
    resourceId: request.id,
    metadata: {
      requestId: request.id,
      requesterEmail: request.email,
      role: givenRole,
      ...(request.via === "partner_link" ? { via: request.via, opportunityId: request.opportunityId, partnerId: request.partnerId } : {}),
      itarRestricted: org.itarRestricted,
      usPersonAttested: attestUsPerson,
      approvedBy: actor.email,
      outcome,
      emailSent,
    },
  });
  revalidatePath("/users");
  return { ok: true, outcome, emailSent };
}

/** Reject with a reason the person reads, always (decision 10). */
export async function rejectAccessRequestAction(input: { requestId: string; reason: string }): Promise<DecideResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  await requireOrgAdmin(organizationId);

  const checked = validateRejectionReason(input.reason);
  if (!checked.ok) return checked;
  const claim = await claimAccessRequest({
    organizationId,
    requestId: input.requestId,
    decision: "rejected",
    decidedByUserId: actor.id,
    reason: checked.reason,
  });
  if (!claim.ok) return claim;
  const request = claim.request;

  let emailSent = false;
  try {
    // A partner colleague reads the customer's name, not "your company" (phase 4).
    const [org] =
      request.via === "partner_link" ? await db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId)).limit(1) : [];
    await sendAccessRequestRejectedEmail({ to: request.email, reason: checked.reason, organizationName: org?.name });
    emailSent = true;
  } catch (err) {
    log.warn("[rejectAccessRequestAction]", "rejected email failed", { requestId: request.id, error: err instanceof Error ? err.message : String(err) });
  }
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "access_request.rejected",
    resourceType: "access_request",
    resourceId: request.id,
    metadata: {
      requestId: request.id,
      requesterEmail: request.email,
      reason: checked.reason,
      rejectedBy: actor.email,
      emailSent,
      ...(request.via === "partner_link" ? { via: request.via, opportunityId: request.opportunityId, partnerId: request.partnerId } : {}),
    },
  });
  revalidatePath("/users");
  return { ok: true, outcome: "rejected", emailSent };
}
