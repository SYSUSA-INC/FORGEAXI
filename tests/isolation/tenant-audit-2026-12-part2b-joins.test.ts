/**
 * BL-TENANT-AUDIT part 2b, joins (docs/audits/10-multi-tenant-firewall-2026-12.md
 * §3.2, L-3 / L-103 / C-7 / C-12), against Postgres, two tenants.
 *
 * A join used to match a tenant table on its foreign key only, so a row of
 * organization A whose key pointed at organization B's opportunity or
 * proposal brought B's title, agency or description into A's read. Every
 * join now also checks the joined table's own organization, and
 * scripts/check-isolation.mjs (rule F) fails a join that does not.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { opportunities, opportunityLessons, proposals } from "@/db/schema";
import { lessonsForContext } from "@/lib/lessons-read";
import { getCustomerVoice } from "@/lib/customer-voice-signals";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

let fx: TwoTenantFixture;

beforeEach(async () => {
  fx = await createTwoTenants("audit-2b-joins");
});

afterEach(async () => {
  await db.update(proposals).set({ opportunityId: fx.orgA.opportunityId }).where(eq(proposals.id, fx.orgA.proposalId));
  await fx.cleanup();
});

async function titlesOfB() {
  const [opp] = await db.select({ title: opportunities.title }).from(opportunities).where(eq(opportunities.id, fx.orgB.opportunityId));
  const [prop] = await db.select({ title: proposals.title }).from(proposals).where(eq(proposals.id, fx.orgB.proposalId));
  return [opp!.title, prop!.title];
}

describe("joins check the joined table's organization", () => {
  it("a lesson of A that points at B's opportunity and proposal does not bring back B's titles", async () => {
    await db.insert(opportunityLessons).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgB.opportunityId,
      proposalId: fx.orgB.proposalId,
      text: "cross-linked lesson",
      status: "confirmed",
      confirmedAt: new Date(),
    });
    const lessons = await lessonsForContext(fx.orgA.organizationId, {});
    const fromB = await titlesOfB();
    expect(lessons.filter((l) => fromB.includes(l.fromTitle ?? ""))).toEqual([]);
    expect(lessons.map((l) => l.text)).not.toContain("cross-linked lesson");
  });

  it("A's proposal whose opportunity key points at B's opportunity reads no customer voice from B", async () => {
    await db.update(proposals).set({ opportunityId: fx.orgB.opportunityId }).where(eq(proposals.id, fx.orgA.proposalId));
    const voice = await getCustomerVoice({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId });
    expect(voice).toBeNull();
  });

  it("A's own lesson and proposal still read as before", async () => {
    await db.insert(opportunityLessons).values({
      organizationId: fx.orgA.organizationId,
      opportunityId: fx.orgA.opportunityId,
      proposalId: fx.orgA.proposalId,
      text: "own lesson",
      status: "confirmed",
      confirmedAt: new Date(),
    });
    const lessons = await lessonsForContext(fx.orgA.organizationId, {});
    expect(lessons.map((l) => l.text)).toContain("own lesson");
    const voice = await getCustomerVoice({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId });
    expect(voice).not.toBeNull();
  });
});
