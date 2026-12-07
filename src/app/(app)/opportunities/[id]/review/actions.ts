"use server";

import { createHash, randomBytes } from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  memberships,
  opportunities,
  opportunityActivities,
  opportunityReviewRequests,
  organizations,
  users,
  type OpportunityReviewRecommendation,
} from "@/db/schema";
import { recordAudit, recordRead } from "@/lib/audit-log";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { sendOpportunityReviewRequestEmail } from "@/lib/email";
import { enforceRateLimit } from "@/lib/rate-limit";
import { dispatchTriggerEvent } from "@/lib/notification-dispatcher";
import { log } from "@/lib/log";
import { teamMemberWhere } from "@/lib/team-members";

export type SendReviewRequestInput = {
  opportunityId: string;
  /** Either reviewerUserId OR (reviewerEmail + reviewerName) is required. */
  reviewerUserId?: string;
  reviewerEmail?: string;
  reviewerName?: string;
  note?: string;
};

export type SendReviewRequestResult =
  | { ok: true; id: string; emailSent: boolean }
  | { ok: false; error: string };

const TOKEN_BYTES = 24; // ~32 chars after base64url

/**
 * BL-TENANT-AUDIT part 2a-2 (R-8): only the sha-256 of a review link's
 * token is stored (migration 0206 hashed the earlier ones), so a copy of
 * the table opens no review page.
 */
function reviewTokenHash(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}
const TOKEN_TTL_HOURS = 72;

export async function sendOpportunityReviewRequestAction(
  input: SendReviewRequestInput,
): Promise<SendReviewRequestResult> {
  const sender = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!input.opportunityId) {
    return { ok: false, error: "Missing opportunity." };
  }

  // Rate limit per org. Stops a malicious member (or a runaway
  // automation) from spamming external reviewers / cost-bombing
  // outbound email.
  const limit = await enforceRateLimit({
    key: `review-request:org:${organizationId}`,
    limit: 20,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    return {
      ok: false,
      error: `Your org has hit the review-request limit (20/hour). Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.`,
    };
  }

  // Resolve reviewer — must be either an in-org user OR an email.
  let reviewerEmail = input.reviewerEmail?.trim() ?? "";
  let reviewerName = input.reviewerName?.trim() ?? "";
  let reviewerUserId: string | null = null;

  if (input.reviewerUserId) {
    const [m] = await db
      .select({
        userId: users.id,
        userName: users.name,
        userEmail: users.email,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(
        and(
          teamMemberWhere(organizationId),
          eq(memberships.userId, input.reviewerUserId),
        ),
      )
      .limit(1);
    if (!m) {
      return { ok: false, error: "Reviewer is not an active member of your org." };
    }
    reviewerUserId = m.userId;
    reviewerEmail = m.userEmail;
    reviewerName = m.userName ?? "";
  } else {
    if (!isLikelyEmail(reviewerEmail)) {
      return { ok: false, error: "Provide a reviewer email or pick a teammate." };
    }
  }

  // Confirm the opportunity belongs to the caller's org.
  const [opp] = await db
    .select()
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, input.opportunityId),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!opp) return { ok: false, error: "Opportunity not found." };

  const [org] = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000);

  const note = (input.note ?? "").trim().slice(0, 2000);

  const [row] = await db
    .insert(opportunityReviewRequests)
    .values({
      organizationId,
      opportunityId: opp.id,
      senderUserId: sender.id,
      reviewerUserId,
      reviewerEmail,
      reviewerName: reviewerName.slice(0, 256),
      token: reviewTokenHash(token),
      note,
      expiresAt,
    })
    .returning({ id: opportunityReviewRequests.id });
  if (!row) return { ok: false, error: "Could not create review request." };

  // Activity entry on the opportunity timeline.
  await db.insert(opportunityActivities).values({
    organizationId,
    opportunityId: opp.id,
    userId: sender.id,
    kind: "note",
    title: "Sent for review",
    body: `Sent to ${reviewerName || reviewerEmail}${note ? ` — ${note}` : ""}`,
    metadata: {
      reviewRequestId: row.id,
      reviewer: reviewerEmail,
    },
  });

  await recordAudit({
    organizationId,
    actor: { userId: sender.id, email: sender.email },
    action: "opportunity.review.request",
    resourceType: "opportunity_review_request",
    resourceId: row.id,
    metadata: {
      opportunityId: opp.id,
      reviewerEmail,
      reviewerUserId,
    },
  });

  // Send the email. Log the failure but don't fail the action — the
  // sender can copy the magic link from the activity entry on the opp.
  let emailSent = false;
  try {
    await sendOpportunityReviewRequestEmail({
      to: reviewerEmail,
      reviewerName,
      senderName: sender.name ?? sender.email ?? "A teammate",
      senderEmail: sender.email ?? "",
      organizationName: org?.name ?? "your organization",
      opportunityTitle: opp.title,
      agency: opp.agency,
      naics: opp.naicsCode,
      setAside: opp.setAside,
      dueDate: opp.responseDueDate
        ? opp.responseDueDate.toLocaleDateString()
        : "—",
      synopsis: opp.description.slice(0, 800),
      note,
      token,
    });
    emailSent = true;
  } catch (err) {
    log.error("[sendOpportunityReviewRequest]", "email", { error: err });
  }

  revalidatePath(`/opportunities/${opp.id}`);
  revalidatePath("/opportunities");
  return { ok: true, id: row.id, emailSent };
}

export type ReviewByTokenResult =
  | {
      ok: true;
      requestId: string;
      organizationName: string;
      opportunity: {
        title: string;
        agency: string;
        office: string;
        solicitationNumber: string;
        naicsCode: string;
        setAside: string;
        dueDate: string | null;
        valueLow: string;
        valueHigh: string;
        description: string;
      };
      sender: { name: string; email: string };
      reviewerName: string;
      note: string;
      expired: boolean;
      completedAt: Date | null;
      recommendation: OpportunityReviewRecommendation;
      comment: string;
    }
  | { ok: false; error: string };

/**
 * Lookup a review request by its token. Used by the public
 * /review/[token] page; no auth required.
 */
export async function getReviewRequestByTokenAction(
  token: string,
): Promise<ReviewByTokenResult> {
  if (!token) return { ok: false, error: "Missing token." };

  const [row] = await db
    .select({
      r: opportunityReviewRequests,
      o: opportunities,
      org: organizations.name,
      senderName: users.name,
      senderEmail: users.email,
    })
    .from(opportunityReviewRequests)
    .innerJoin(
      opportunities,
      and(eq(opportunityReviewRequests.opportunityId, opportunities.id), eq(opportunities.organizationId, opportunityReviewRequests.organizationId)),
    )
    .innerJoin(
      organizations,
      eq(opportunityReviewRequests.organizationId, organizations.id),
    )
    .leftJoin(
      users,
      eq(opportunityReviewRequests.senderUserId, users.id),
    )
    .where(eq(opportunityReviewRequests.token, reviewTokenHash(token)))
    .limit(1);

  if (!row) return { ok: false, error: "Review link not found or already revoked." };

  const expired = row.r.expiresAt.getTime() < Date.now();

  // Token-scoped read; the reviewer may be an external user without
  // an account. Pin the actor identity to the reviewer-email snapshot
  // on the request row so the audit trail captures who loaded the
  // link without requiring an authenticated session.
  await recordRead({
    organizationId: row.r.organizationId,
    actor: { userId: row.r.reviewerUserId, email: row.r.reviewerEmail },
    action: "opportunity.review.link_loaded",
    resourceType: "opportunity_review_request",
    resourceId: row.r.id,
    metadata: {
      opportunityId: row.o.id,
      expired,
      completed: row.r.completedAt !== null,
    },
  });

  // An expired link keeps its audit trail but stops carrying the
  // opportunity payload; only the submit path refused expired tokens
  // before (BL-TENANT-AUDIT 2026-09).
  if (expired) {
    return { ok: false, error: "This review link has expired. Ask the sender for a new one." };
  }

  return {
    ok: true,
    requestId: row.r.id,
    organizationName: row.org,
    opportunity: {
      title: row.o.title,
      agency: row.o.agency,
      office: row.o.office,
      solicitationNumber: row.o.solicitationNumber,
      naicsCode: row.o.naicsCode,
      setAside: row.o.setAside,
      dueDate: row.o.responseDueDate
        ? row.o.responseDueDate.toISOString()
        : null,
      valueLow: row.o.valueLow,
      valueHigh: row.o.valueHigh,
      description: row.o.description,
    },
    sender: {
      name: row.senderName ?? "A teammate",
      email: row.senderEmail ?? "",
    },
    reviewerName: row.r.reviewerName,
    note: row.r.note,
    expired,
    completedAt: row.r.completedAt,
    recommendation: row.r.recommendation,
    comment: row.r.comment,
  };
}

export type SubmitReviewInput = {
  token: string;
  recommendation: "bid" | "no_bid" | "more_info";
  comment?: string;
};

export type SubmitReviewResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Reviewer's submission. Token-authed (no login required). When the
 * recommendation is "bid", we auto-advance the opportunity stage from
 * `identified` to `qualification` per product decision. We only
 * advance if the current stage is still `identified` — don't clobber
 * a manager who has already moved it forward.
 */
export async function submitOpportunityReviewAction(
  input: SubmitReviewInput,
): Promise<SubmitReviewResult> {
  if (!input.token) return { ok: false, error: "Missing token." };
  if (!["bid", "no_bid", "more_info"].includes(input.recommendation)) {
    return { ok: false, error: "Invalid recommendation." };
  }

  const [row] = await db
    .select()
    .from(opportunityReviewRequests)
    .where(eq(opportunityReviewRequests.token, reviewTokenHash(input.token)))
    .limit(1);
  if (!row) return { ok: false, error: "Review link not found." };
  if (row.completedAt) {
    return { ok: false, error: "This review has already been submitted." };
  }
  if (row.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "This review link has expired." };
  }

  const comment = (input.comment ?? "").trim().slice(0, 4000);
  const now = new Date();

  // C-9 (BL-TENANT-AUDIT part 2c): every statement after the token
  // lookup is scoped by the token row's organization, and the claim is
  // atomic: two racing submissions of one link cannot both land.
  const [claimed] = await db
    .update(opportunityReviewRequests)
    .set({
      recommendation: input.recommendation,
      comment,
      completedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(opportunityReviewRequests.id, row.id),
        eq(opportunityReviewRequests.organizationId, row.organizationId),
        isNull(opportunityReviewRequests.completedAt),
      ),
    )
    .returning({ id: opportunityReviewRequests.id });
  if (!claimed) {
    return { ok: false, error: "This review has already been submitted." };
  }

  // Token-scoped submission — derive actor from the request row.
  await recordAudit({
    organizationId: row.organizationId,
    actor: { userId: row.reviewerUserId, email: row.reviewerEmail },
    action: "opportunity.review.submit",
    resourceType: "opportunity_review_request",
    resourceId: row.id,
    metadata: {
      opportunityId: row.opportunityId,
      recommendation: input.recommendation,
      reviewerEmail: row.reviewerEmail,
    },
  });

  // The opportunity, in the request row's organization only: a row that
  // names another company's opportunity writes nothing on its timeline
  // (BL-TENANT-AUDIT part 2d-1; the 0208 trigger refuses such a write).
  const [opp] = await db
    .select({ id: opportunities.id, stage: opportunities.stage })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, row.opportunityId),
        eq(opportunities.organizationId, row.organizationId),
      ),
    )
    .limit(1);
  if (!opp) return { ok: true };

  // Activity entry capturing the verdict.
  await db.insert(opportunityActivities).values({
    organizationId: row.organizationId,
    opportunityId: opp.id,
    userId: row.reviewerUserId,
    kind: "gate_decision",
    title: `Review recommendation — ${labelFor(input.recommendation)}`,
    body:
      `From ${row.reviewerName || row.reviewerEmail}` +
      (comment ? `\n\n${comment}` : ""),
    metadata: {
      reviewRequestId: row.id,
      recommendation: input.recommendation,
      reviewerEmail: row.reviewerEmail,
    },
  });

  // Auto-advance to `qualification` on Bid, but only if still in
  // `identified`. Don't clobber a manager who has already moved it.
  if (input.recommendation === "bid") {
    if (opp.stage === "identified") {
      await db
        .update(opportunities)
        .set({ stage: "qualification", updatedAt: now })
        .where(
          and(
            eq(opportunities.id, opp.id),
            eq(opportunities.organizationId, row.organizationId),
          ),
        );
      await db.insert(opportunityActivities).values({
        organizationId: row.organizationId,
        opportunityId: opp.id,
        userId: row.reviewerUserId,
        kind: "stage_change",
        title: "Auto-advanced to Qualification",
        body: "Reviewer recommended Bid; stage moved from Identified to Qualification.",
        metadata: {
          fromStage: "identified",
          toStage: "qualification",
          source: "review_recommendation",
        },
      });
      await recordAudit({
        organizationId: row.organizationId,
        actor: { userId: row.reviewerUserId, email: row.reviewerEmail },
        action: "opportunity.advance_stage",
        resourceType: "opportunity",
        resourceId: opp.id,
        metadata: {
          fromStage: "identified",
          toStage: "qualification",
          source: "review_recommendation",
        },
      });
    }
  }

  // Notify the sender.
  if (row.senderUserId) {
    const [opp] = await db
      .select({ title: opportunities.title })
      .from(opportunities)
      .where(
        and(
          eq(opportunities.id, row.opportunityId),
          eq(opportunities.organizationId, row.organizationId),
        ),
      )
      .limit(1);
    const subject = `Review back — ${labelFor(input.recommendation)}: ${opp?.title ?? "an opportunity"}`;
    const body =
      `${row.reviewerName || row.reviewerEmail} recommended ${labelFor(input.recommendation)}.` +
      (comment ? `\n\n"${comment.slice(0, 300)}"` : "");
    // BL-13 — fire the rules engine. Default seeded rule
    // (`opportunity_reviewed`) delivers to the opportunity owner
    // via the `opportunity_owner` formula.
    await dispatchTriggerEvent({
      organizationId: row.organizationId,
      kind: "opportunity_reviewed",
      payload: {
        opportunityId: row.opportunityId,
        opportunityReviewId: row.id,
        recommendation: input.recommendation,
        senderUserId: row.senderUserId,
        reviewerUserId: row.reviewerUserId,
      },
      subject,
      body,
      linkPath: `/opportunities/${row.opportunityId}`,
      actorUserId: row.reviewerUserId ?? undefined,
    });
  }

  revalidatePath(`/opportunities/${row.opportunityId}`);
  // Auto-advance via Bid recommendation can change the org's
  // stage-stat aggregates; refresh the dashboard + Command Center.
  if (input.recommendation === "bid") {
    revalidatePath("/opportunities");
    revalidatePath("/");
  }
  return { ok: true };
}

function labelFor(rec: "bid" | "no_bid" | "more_info"): string {
  if (rec === "bid") return "Bid";
  if (rec === "no_bid") return "No-bid";
  return "More info";
}

function isLikelyEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/**
 * For the modal — list active org members the sender can pick from.
 */
export async function listOrgReviewerCandidatesAction(): Promise<
  { id: string; name: string; email: string }[]
> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
    })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(
      and(
        teamMemberWhere(organizationId),
      ),
    );

  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? "",
    email: r.email,
  }));
}
