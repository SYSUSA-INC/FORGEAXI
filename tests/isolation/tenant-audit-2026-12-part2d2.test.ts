/**
 * BL-TENANT-AUDIT 2026-12 part 2d-2 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md),
 * against Postgres, two tenants: the five review tables carry their
 * company (migration 0209).
 *
 * - an insert that leaves the company out (code from the previous
 *   deployment) gets the proposal's company (a round) or the round's
 *   company (its four children) from the trigger;
 * - a row naming another company than its parent's is refused, on insert
 *   and when its parent is changed;
 * - the fixed writes (cancel, comment delete) and the checklist upsert
 *   store and touch only the caller's rows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock(), signOut: vi.fn(), signIn: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

import { db } from "@/db";
import {
  proposalReviewAssignments,
  proposalReviewChecklistItems,
  proposalReviewComments,
  proposalReviewSectionAssignments,
  proposalReviews,
  proposalSections,
} from "@/db/schema";
import { cancelReviewAction, deleteReviewCommentAction } from "@/app/(app)/proposals/[id]/reviews/actions";
import { setChecklistItem } from "@/lib/review-workflow";
import { REVIEW_CHECKLIST_TEMPLATES } from "@/lib/review-workflow-logic";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;
let reviewA: string;
let reviewB: string;

function signedInAsA() {
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2d2");
  const [a] = await db
    .insert(proposalReviews)
    .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, color: "red", status: "in_progress", checklist: REVIEW_CHECKLIST_TEMPLATES.red })
    .returning({ id: proposalReviews.id });
  const [b] = await db
    .insert(proposalReviews)
    .values({ organizationId: fx.orgB.organizationId, proposalId: fx.orgB.proposalId, color: "red", status: "in_progress", checklist: REVIEW_CHECKLIST_TEMPLATES.red })
    .returning({ id: proposalReviews.id });
  reviewA = a!.id;
  reviewB = b!.id;
});

afterEach(async () => {
  await fx.cleanup();
  authMock.mockReset();
});

describe("S-1 part 2d-2: the review tables carry their company", () => {
  it("an insert without the company gets its parent's", async () => {
    await db.execute(sql`INSERT INTO proposal_review (proposal_id, color) VALUES (${fx.orgB.proposalId}, 'pink')`);
    const rounds = await db
      .select({ organizationId: proposalReviews.organizationId })
      .from(proposalReviews)
      .where(and(eq(proposalReviews.organizationId, fx.orgB.organizationId), eq(proposalReviews.proposalId, fx.orgB.proposalId)));
    expect(rounds.length).toBe(2);

    await db.execute(sql`INSERT INTO proposal_review_comment (review_id, body) VALUES (${reviewB}, 'old code')`);
    await db.execute(sql`INSERT INTO proposal_review_assignment (review_id, user_id) VALUES (${reviewB}, ${fx.orgB.userId})`);
    await db.execute(sql`INSERT INTO proposal_review_checklist_item (review_id, user_id, item_key) VALUES (${reviewB}, ${fx.orgB.userId}, 'k')`);
    const [comment] = await db
      .select({ organizationId: proposalReviewComments.organizationId })
      .from(proposalReviewComments)
      .where(and(eq(proposalReviewComments.organizationId, fx.orgB.organizationId), eq(proposalReviewComments.reviewId, reviewB)));
    expect(comment?.organizationId).toBe(fx.orgB.organizationId);
    const [assignment] = await db
      .select({ organizationId: proposalReviewAssignments.organizationId })
      .from(proposalReviewAssignments)
      .where(and(eq(proposalReviewAssignments.organizationId, fx.orgB.organizationId), eq(proposalReviewAssignments.reviewId, reviewB)));
    expect(assignment?.organizationId).toBe(fx.orgB.organizationId);
    const [tick] = await db
      .select({ organizationId: proposalReviewChecklistItems.organizationId })
      .from(proposalReviewChecklistItems)
      .where(and(eq(proposalReviewChecklistItems.organizationId, fx.orgB.organizationId), eq(proposalReviewChecklistItems.reviewId, reviewB)));
    expect(tick?.organizationId).toBe(fx.orgB.organizationId);
  });

  it("a row naming another company than its parent's is refused, on insert and on a change of parent", async () => {
    await expect(
      db.insert(proposalReviews).values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgB.proposalId, color: "pink" }),
    ).rejects.toThrow();
    await expect(
      db.insert(proposalReviewComments).values({ organizationId: fx.orgA.organizationId, reviewId: reviewB, body: "wrong company" }),
    ).rejects.toThrow();
    await expect(
      db.insert(proposalReviewAssignments).values({ organizationId: fx.orgA.organizationId, reviewId: reviewB, userId: fx.orgA.userId }),
    ).rejects.toThrow();
    await expect(
      db.insert(proposalReviewChecklistItems).values({ organizationId: fx.orgA.organizationId, reviewId: reviewB, userId: fx.orgA.userId, itemKey: "k" }),
    ).rejects.toThrow();
    const [sectionB] = await db
      .insert(proposalSections)
      .values({ organizationId: fx.orgB.organizationId, proposalId: fx.orgB.proposalId, kind: "technical", title: "B section" })
      .returning({ id: proposalSections.id });
    await expect(
      db.insert(proposalReviewSectionAssignments).values({ organizationId: fx.orgA.organizationId, reviewId: reviewB, userId: fx.orgA.userId, sectionId: sectionB!.id }),
    ).rejects.toThrow();

    const [mine] = await db
      .insert(proposalReviewComments)
      .values({ organizationId: fx.orgA.organizationId, reviewId: reviewA, body: "mine" })
      .returning({ id: proposalReviewComments.id });
    await expect(
      db.execute(sql`UPDATE proposal_review_comment SET review_id = ${reviewB} WHERE id = ${mine!.id}`),
    ).rejects.toThrow();
    await expect(
      db.execute(sql`UPDATE proposal_review SET proposal_id = ${fx.orgB.proposalId} WHERE id = ${reviewA}`),
    ).rejects.toThrow();
  });

  it("the fixed writes leave another company's round and comment alone", async () => {
    const [commentB] = await db
      .insert(proposalReviewComments)
      .values({ organizationId: fx.orgB.organizationId, reviewId: reviewB, body: "B's comment" })
      .returning({ id: proposalReviewComments.id });
    signedInAsA();
    const cancelled = await cancelReviewAction(reviewB);
    expect(cancelled.ok).toBe(false);
    const deleted = await deleteReviewCommentAction(commentB!.id);
    expect(deleted.ok).toBe(false);

    const [b] = await db
      .select({ status: proposalReviews.status })
      .from(proposalReviews)
      .where(and(eq(proposalReviews.organizationId, fx.orgB.organizationId), eq(proposalReviews.id, reviewB)));
    expect(b?.status).toBe("in_progress");
    const left = await db
      .select({ id: proposalReviewComments.id })
      .from(proposalReviewComments)
      .where(and(eq(proposalReviewComments.organizationId, fx.orgB.organizationId), eq(proposalReviewComments.id, commentB!.id)));
    expect(left.length).toBe(1);

    const own = await cancelReviewAction(reviewA);
    expect(own.ok).toBe(true);
  });

  it("the checklist upsert stores the caller's company and touches only its own ticks", async () => {
    const itemKey = REVIEW_CHECKLIST_TEMPLATES.red[0]!.key;
    await db.insert(proposalReviewAssignments).values([
      { organizationId: fx.orgA.organizationId, reviewId: reviewA, userId: fx.orgA.userId },
      { organizationId: fx.orgB.organizationId, reviewId: reviewB, userId: fx.orgB.userId },
    ]);
    await db.insert(proposalReviewChecklistItems).values({ organizationId: fx.orgB.organizationId, reviewId: reviewB, userId: fx.orgB.userId, itemKey, checked: true, note: "B" });
    const actor = { userId: fx.orgA.userId, email: "admin@a.test" };

    const first = await setChecklistItem({ organizationId: fx.orgA.organizationId, reviewId: reviewA, userId: fx.orgA.userId, itemKey, checked: true, note: "one", actor });
    expect(first.ok).toBe(true);
    const second = await setChecklistItem({ organizationId: fx.orgA.organizationId, reviewId: reviewA, userId: fx.orgA.userId, itemKey, checked: false, note: "two", actor });
    expect(second.ok).toBe(true);
    const refused = await setChecklistItem({ organizationId: fx.orgA.organizationId, reviewId: reviewB, userId: fx.orgB.userId, itemKey, checked: false, note: "A was here", actor });
    expect(refused.ok).toBe(false);

    const a = await db
      .select({ organizationId: proposalReviewChecklistItems.organizationId, checked: proposalReviewChecklistItems.checked, note: proposalReviewChecklistItems.note })
      .from(proposalReviewChecklistItems)
      .where(and(eq(proposalReviewChecklistItems.organizationId, fx.orgA.organizationId), eq(proposalReviewChecklistItems.reviewId, reviewA)));
    expect(a).toEqual([{ organizationId: fx.orgA.organizationId, checked: false, note: "two" }]);
    const [b] = await db
      .select({ checked: proposalReviewChecklistItems.checked, note: proposalReviewChecklistItems.note })
      .from(proposalReviewChecklistItems)
      .where(and(eq(proposalReviewChecklistItems.organizationId, fx.orgB.organizationId), eq(proposalReviewChecklistItems.reviewId, reviewB)));
    expect(b).toEqual({ checked: true, note: "B" });
  });
});
