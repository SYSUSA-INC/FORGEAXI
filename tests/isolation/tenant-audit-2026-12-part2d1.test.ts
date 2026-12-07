/**
 * BL-TENANT-AUDIT 2026-12 part 2d-1 (S-1; docs/design/BL-TENANT-AUDIT_PART2D_S1.md),
 * against Postgres, two tenants: the opportunity's three child tables
 * carry their company (migration 0208).
 *
 * - an insert that leaves the company out (code from the previous
 *   deployment) gets the opportunity's company from the trigger;
 * - a child naming another company than its opportunity's is refused, on
 *   insert and when its opportunity is changed;
 * - the actions store the company, and the evaluation upsert writes only
 *   the caller's row.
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
import { opportunityActivities, opportunityCompetitors, opportunityEvaluations } from "@/db/schema";
import { addCompetitorAction, saveEvaluationAction } from "@/app/(app)/opportunities/[id]/evaluation-actions";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;

function signedInAsA() {
  authMock.mockResolvedValue({ user: { id: fx.orgA.userId, email: "admin@a.test", isSuperadmin: false, organizationId: fx.orgA.organizationId, role: "admin", mfa: "ok", pid: null } });
}

beforeEach(async () => {
  fx = await createTwoTenants("audit-2d1");
});

afterEach(async () => {
  await fx.cleanup();
  authMock.mockReset();
});

describe("S-1 part 2d-1: the opportunity's child tables carry their company", () => {
  it("an insert without the company gets the opportunity's", async () => {
    await db.execute(sql`INSERT INTO opportunity_activity (opportunity_id, kind, title) VALUES (${fx.orgB.opportunityId}, 'note', 'old code')`);
    const [row] = await db
      .select({ organizationId: opportunityActivities.organizationId })
      .from(opportunityActivities)
      .where(and(eq(opportunityActivities.organizationId, fx.orgB.organizationId), eq(opportunityActivities.opportunityId, fx.orgB.opportunityId)));
    expect(row?.organizationId).toBe(fx.orgB.organizationId);
  });

  it("a child naming another company than its opportunity's is refused, on insert and on a change of opportunity", async () => {
    await expect(
      db.insert(opportunityCompetitors).values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgB.opportunityId, name: "Wrong company" }),
    ).rejects.toThrow();
    await expect(
      db.insert(opportunityEvaluations).values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgB.opportunityId }),
    ).rejects.toThrow();

    const [mine] = await db
      .insert(opportunityActivities)
      .values({ organizationId: fx.orgA.organizationId, opportunityId: fx.orgA.opportunityId, title: "mine" })
      .returning({ id: opportunityActivities.id });
    await expect(
      db.execute(sql`UPDATE opportunity_activity SET opportunity_id = ${fx.orgB.opportunityId} WHERE id = ${mine!.id}`),
    ).rejects.toThrow();
  });

  it("the actions store the caller's company", async () => {
    signedInAsA();
    const added = await addCompetitorAction({ opportunityId: fx.orgA.opportunityId, name: "Incumbent Co", isIncumbent: true });
    expect(added.ok).toBe(true);
    const saved = await saveEvaluationAction({ opportunityId: fx.orgA.opportunityId, strategicFit: 80, customerRelationship: 70, competitivePosture: 60, resourceAvailability: 50, financialAttractiveness: 40, rationale: "fits" });
    expect(saved.ok).toBe(true);

    const comps = await db
      .select({ organizationId: opportunityCompetitors.organizationId })
      .from(opportunityCompetitors)
      .where(and(eq(opportunityCompetitors.organizationId, fx.orgA.organizationId), eq(opportunityCompetitors.opportunityId, fx.orgA.opportunityId)));
    expect(comps).toEqual([{ organizationId: fx.orgA.organizationId }]);
    const evals = await db
      .select({ organizationId: opportunityEvaluations.organizationId, strategicFit: opportunityEvaluations.strategicFit })
      .from(opportunityEvaluations)
      .where(and(eq(opportunityEvaluations.organizationId, fx.orgA.organizationId), eq(opportunityEvaluations.opportunityId, fx.orgA.opportunityId)));
    expect(evals).toEqual([{ organizationId: fx.orgA.organizationId, strategicFit: 80 }]);
    const acts = await db
      .select({ organizationId: opportunityActivities.organizationId })
      .from(opportunityActivities)
      .where(and(eq(opportunityActivities.organizationId, fx.orgA.organizationId), eq(opportunityActivities.opportunityId, fx.orgA.opportunityId)));
    expect(acts.length).toBe(2);
  });

  it("another company's opportunity is refused by the actions and its rows stay untouched", async () => {
    await db.insert(opportunityEvaluations).values({ organizationId: fx.orgB.organizationId, opportunityId: fx.orgB.opportunityId, strategicFit: 10 });
    signedInAsA();
    const saved = await saveEvaluationAction({ opportunityId: fx.orgB.opportunityId, strategicFit: 99, customerRelationship: 99, competitivePosture: 99, resourceAvailability: 99, financialAttractiveness: 99, rationale: "x" });
    expect(saved.ok).toBe(false);
    const [b] = await db
      .select({ strategicFit: opportunityEvaluations.strategicFit })
      .from(opportunityEvaluations)
      .where(and(eq(opportunityEvaluations.organizationId, fx.orgB.organizationId), eq(opportunityEvaluations.opportunityId, fx.orgB.opportunityId)));
    expect(b?.strategicFit).toBe(10);
  });
});
