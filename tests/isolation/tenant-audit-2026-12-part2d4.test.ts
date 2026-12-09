/**
 * BL-TENANT-AUDIT 2026-12 part 2d-4 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md),
 * against Postgres, two tenants: `proposal_section` carries its company
 * (migration 0211).
 *
 * - an insert that leaves the company out (code from the previous
 *   deployment, the collab service) gets the proposal's company from the
 *   trigger;
 * - a section naming another company than its proposal's is refused, on
 *   insert and when its proposal is changed;
 * - the actions store the company, and the remove leaves another
 *   company's section alone.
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
import { proposalSections } from "@/db/schema";
import { addCustomSectionAction, removeSectionAction } from "@/app/(app)/proposals/actions";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;

function signedInAsA() {
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2d4");
});

afterEach(async () => {
  await fx.cleanup();
  authMock.mockReset();
});

describe("S-1 part 2d-4: proposal_section carries its company", () => {
  it("an insert without the company gets the proposal's", async () => {
    await db.execute(sql`INSERT INTO proposal_section (proposal_id, kind, title) VALUES (${fx.orgB.proposalId}, 'technical', 'old code')`);
    const [row] = await db
      .select({ organizationId: proposalSections.organizationId })
      .from(proposalSections)
      .where(and(eq(proposalSections.organizationId, fx.orgB.organizationId), eq(proposalSections.proposalId, fx.orgB.proposalId)));
    expect(row?.organizationId).toBe(fx.orgB.organizationId);
  });

  it("a section naming another company than its proposal's is refused, on insert and on a change of proposal", async () => {
    await expect(
      db.insert(proposalSections).values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgB.proposalId, kind: "technical", title: "wrong company" }),
    ).rejects.toThrow();
    const [mine] = await db
      .insert(proposalSections)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, kind: "technical", title: "mine" })
      .returning({ id: proposalSections.id });
    await expect(
      db.execute(sql`UPDATE proposal_section SET proposal_id = ${fx.orgB.proposalId} WHERE id = ${mine!.id}`),
    ).rejects.toThrow();
  });

  it("the actions store the caller's company and leave another company's section alone", async () => {
    signedInAsA();
    const added = await addCustomSectionAction({ proposalId: fx.orgA.proposalId, kind: "technical", title: "Transition plan" });
    expect(added.ok).toBe(true);
    const mine = await db
      .select({ organizationId: proposalSections.organizationId })
      .from(proposalSections)
      .where(and(eq(proposalSections.organizationId, fx.orgA.organizationId), eq(proposalSections.proposalId, fx.orgA.proposalId)));
    expect(mine).toEqual([{ organizationId: fx.orgA.organizationId }]);

    const [theirs] = await db
      .insert(proposalSections)
      .values({ organizationId: fx.orgB.organizationId, proposalId: fx.orgB.proposalId, kind: "technical", title: "B's section" })
      .returning({ id: proposalSections.id });
    // A names its own proposal with B's section id: nothing of B's changes.
    await removeSectionAction(fx.orgA.proposalId, theirs!.id);
    const left = await db
      .select({ id: proposalSections.id })
      .from(proposalSections)
      .where(and(eq(proposalSections.organizationId, fx.orgB.organizationId), eq(proposalSections.id, theirs!.id)));
    expect(left.length).toBe(1);
  });
});
