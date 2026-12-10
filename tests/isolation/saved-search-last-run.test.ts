/**
 * BL-STAB-14b item 19 — Saved searches' "Last run" never changed: nothing
 * called the stamp. The awards and 8(a) firms pages now stamp it when they
 * run a saved search; only its owner's run counts, inside its company.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bdSavedSearches } from "@/db/schema";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const sessionUserStub = {
  id: "PLACEHOLDER",
  email: "a@saved-search-last-run.test",
  name: "A",
  image: null as null,
  isSuperadmin: false as const,
  organizationId: "PLACEHOLDER",
  role: "admin" as const,
};

vi.mock("@/lib/auth-helpers", () => ({
  requireAuth: async () => sessionUserStub,
  requireCurrentOrg: async () => ({ user: sessionUserStub, organizationId: sessionUserStub.organizationId, isImpersonating: false }),
  getSessionUser: async () => sessionUserStub,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { touchSavedSearchLastRunAction } from "@/app/(app)/intelligence/saved-searches/actions";

describe("BL-STAB-14b item 19 — a saved search's Last run", () => {
  let fx: TwoTenantFixture;
  let id: string;

  beforeEach(async () => {
    fx = await createTwoTenants("lastrun");
    const [row] = await db
      .insert(bdSavedSearches)
      .values({ organizationId: fx.orgA.organizationId, createdBy: fx.orgA.userId, name: "Ending soon", kind: "awards", criteria: {} })
      .returning({ id: bdSavedSearches.id });
    id = row.id;
  });

  afterEach(async () => {
    await fx.cleanup();
  });

  const lastRun = async () => (await db.select({ at: bdSavedSearches.lastRunAt }).from(bdSavedSearches).where(eq(bdSavedSearches.id, id)))[0]?.at ?? null;

  it("is stamped by its owner's run only, never from another company", async () => {
    sessionUserStub.id = fx.orgB.userId;
    sessionUserStub.organizationId = fx.orgB.organizationId;
    await touchSavedSearchLastRunAction(id);
    expect(await lastRun()).toBeNull();

    sessionUserStub.id = fx.orgA.userId;
    sessionUserStub.organizationId = fx.orgA.organizationId;
    await touchSavedSearchLastRunAction(id);
    expect(await lastRun()).toBeInstanceOf(Date);
  });

  it("both search pages stamp the saved search they run", () => {
    for (const file of ["awards/AwardsSearchClient.tsx", "firms/FirmsSearchClient.tsx"]) {
      const src = readFileSync(join(process.cwd(), "src/app/(app)/intelligence", file), "utf8");
      expect(src).toMatch(/if \(savedSearchId\) void touchSavedSearchLastRunAction\(savedSearchId\)/);
    }
    for (const file of ["awards/page.tsx", "firms/page.tsx"]) {
      const src = readFileSync(join(process.cwd(), "src/app/(app)/intelligence", file), "utf8");
      expect(src).toContain("savedSearchId=");
    }
  });
});
