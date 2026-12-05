/**
 * BL-TENANT-AUDIT part 2b-2 (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2), against Postgres, two tenants:
 *
 * - L-104 / J-1: the winner analysis, the protest check and the proposal
 *   scan check that the proposal is the caller's before any gate, quota or
 *   rate limit is spent, and key the limit by organization; another
 *   organization's proposal id spends nothing of its owner's;
 * - L-1: the workspace an audit row about a person goes to before their
 *   session has one is an active membership, the oldest first.
 *
 * L-6 (the Stripe add-on lookup within the bound tenant) is in
 * tests/isolation/addons.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, like } from "drizzle-orm";

import { db } from "@/db";
import { memberships, rateLimitCounters } from "@/db/schema";
import { runWinnerAnalysis } from "@/lib/winner-analysis";
import { runProtestCheck } from "@/lib/protest-check";
import { runProposalScan } from "@/lib/proposal-scan-run";
import { firstWorkspaceOf } from "@/lib/mfa-store";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;

beforeEach(async () => {
  fx = await createTwoTenants("audit-2b2");
});

afterEach(async () => {
  await db.delete(rateLimitCounters).where(like(rateLimitCounters.key, `%${fx.orgA.proposalId}%`));
  await fx.cleanup();
});

async function countersFor(proposalId: string) {
  return db.select({ key: rateLimitCounters.key }).from(rateLimitCounters).where(like(rateLimitCounters.key, `%${proposalId}%`));
}

describe("L-104: AI limits are spent only after the ownership check", () => {
  const actor = { userId: "u", email: null };

  it("another organization's proposal id is refused before any limit is spent", async () => {
    const asB = { organizationId: fx.orgB.organizationId, proposalId: fx.orgA.proposalId, actor: { ...actor, userId: fx.orgB.userId } };
    expect(await runWinnerAnalysis(asB)).toEqual({ ok: false, error: "Proposal not found." });
    expect(await runProtestCheck(asB)).toEqual({ ok: false, error: "Proposal not found." });
    expect(await runProposalScan(fx.orgB.organizationId, fx.orgA.proposalId)).toEqual({ ok: false, error: "Proposal not found." });
    expect(await countersFor(fx.orgA.proposalId)).toEqual([]);
  });
});

describe("L-1: firstWorkspaceOf takes an active membership, the oldest first", () => {
  it("skips a disabled membership even when it is the older one", async () => {
    await db
      .update(memberships)
      .set({ createdAt: new Date("2026-01-02T00:00:00Z") })
      .where(and(eq(memberships.userId, fx.orgA.userId), eq(memberships.organizationId, fx.orgA.organizationId)));
    await db.insert(memberships).values({
      userId: fx.orgA.userId,
      organizationId: fx.orgB.organizationId,
      role: "viewer",
      status: "disabled",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    expect(await firstWorkspaceOf(fx.orgA.userId)).toBe(fx.orgA.organizationId);

    await db
      .update(memberships)
      .set({ status: "disabled" })
      .where(and(eq(memberships.userId, fx.orgA.userId), eq(memberships.organizationId, fx.orgA.organizationId)));
    expect(await firstWorkspaceOf(fx.orgA.userId)).toBeNull();
  });
});
