/**
 * BL-TENANT-AUDIT 2026-12 part 2d-3 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md),
 * against Postgres, two tenants: `compliance_item` carries its company
 * (migration 0210).
 *
 * - an insert that leaves the company out (code from the previous
 *   deployment) gets the proposal's company from the trigger;
 * - an item naming another company than its proposal's is refused, on
 *   insert and when its proposal is changed;
 * - the actions store the company, and the update and delete leave
 *   another company's item alone.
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
import { complianceItems } from "@/db/schema";
import {
  createComplianceItemAction,
  deleteComplianceItemAction,
  updateComplianceItemAction,
} from "@/app/(app)/proposals/[id]/compliance/actions";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;

function signedInAsA() {
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2d3");
});

afterEach(async () => {
  await fx.cleanup();
  authMock.mockReset();
});

describe("S-1 part 2d-3: compliance_item carries its company", () => {
  it("an insert without the company gets the proposal's", async () => {
    await db.execute(sql`INSERT INTO compliance_item (proposal_id, requirement_text) VALUES (${fx.orgB.proposalId}, 'old code')`);
    const [row] = await db
      .select({ organizationId: complianceItems.organizationId })
      .from(complianceItems)
      .where(and(eq(complianceItems.organizationId, fx.orgB.organizationId), eq(complianceItems.proposalId, fx.orgB.proposalId)));
    expect(row?.organizationId).toBe(fx.orgB.organizationId);
  });

  it("an item naming another company than its proposal's is refused, on insert and on a change of proposal", async () => {
    await expect(
      db.insert(complianceItems).values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgB.proposalId, requirementText: "wrong company" }),
    ).rejects.toThrow();
    const [mine] = await db
      .insert(complianceItems)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, requirementText: "mine" })
      .returning({ id: complianceItems.id });
    await expect(
      db.execute(sql`UPDATE compliance_item SET proposal_id = ${fx.orgB.proposalId} WHERE id = ${mine!.id}`),
    ).rejects.toThrow();
  });

  it("the actions store the caller's company and leave another company's item alone", async () => {
    signedInAsA();
    const created = await createComplianceItemAction(fx.orgA.proposalId, { category: "section_l", number: "L.1", requirementText: "Describe the approach.", volume: "", rfpPageReference: "", proposalSectionId: null, proposalPageReference: "", status: "not_addressed", notes: "", ownerUserId: null });
    expect(created.ok).toBe(true);
    const mine = await db
      .select({ organizationId: complianceItems.organizationId })
      .from(complianceItems)
      .where(and(eq(complianceItems.organizationId, fx.orgA.organizationId), eq(complianceItems.proposalId, fx.orgA.proposalId)));
    expect(mine).toEqual([{ organizationId: fx.orgA.organizationId }]);

    const [theirs] = await db
      .insert(complianceItems)
      .values({ organizationId: fx.orgB.organizationId, proposalId: fx.orgB.proposalId, requirementText: "B's requirement" })
      .returning({ id: complianceItems.id });
    // A names its own proposal with B's item id: nothing of B's changes.
    await updateComplianceItemAction(fx.orgA.proposalId, theirs!.id, { requirementText: "A was here" });
    await deleteComplianceItemAction(fx.orgA.proposalId, theirs!.id);
    const [b] = await db
      .select({ requirementText: complianceItems.requirementText })
      .from(complianceItems)
      .where(and(eq(complianceItems.organizationId, fx.orgB.organizationId), eq(complianceItems.id, theirs!.id)));
    expect(b?.requirementText).toBe("B's requirement");
  });
});
