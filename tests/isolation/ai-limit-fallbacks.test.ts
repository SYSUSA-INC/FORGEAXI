/**
 * BL-AI-COST part 2b — screens that fall back when the AI is refused say
 * so when a monthly limit refused it (Postgres; the gateway is mocked to
 * refuse as a person's or a feature's limit does). Asserts: Ask the
 * Brain still quotes its source and carries the limit; Suggest graphics
 * and the onboarding proposal keep their rule-based versions and carry
 * the limit; compliance auto-map returns the limit instead of "no usable
 * mappings"; the request is given back each time.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { complianceItems, knowledgeEntries, organizations, proposalSections } from "@/db/schema";
import { createTierAndSubscribe, createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";

const LIMIT =
  "You have used your 1 AI request for December, the monthly limit your company admin set for you. It resets on 1 January; a company admin can change it on Settings → AI Engine.";

const refunds = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/lib/ai", async (importOriginal) => {
  const gates = await import("@/lib/subscription-gates");
  return {
    ...(await importOriginal<typeof import("@/lib/ai")>()),
    getAIProviderStatus: () => ({ active: { name: "anthropic" } }),
    completeStructuredForTenant: async () => {
      throw new gates.QuotaExceededError("aiRequestsPerMonth", 1, 1, null, LIMIT);
    },
  };
});
vi.mock("@/lib/subscription-gates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/subscription-gates")>()),
  refundQuota: async () => {
    refunds.n += 1;
  },
}));

import { answerFromBrain } from "@/lib/brain-answer";
import { computeComplianceAutoMap } from "@/lib/compliance-automap";
import { suggestSectionGraphics } from "@/lib/graphics";
import { proposeOnboarding } from "@/lib/onboarding";

const TEXT =
  "Users reach the portal through single sign-on. The portal calls the API gateway, which routes requests to the ticketing service and the reporting dashboard. Both services write to the database and stream events to the SIEM. Everything runs in AWS GovCloud with monitoring on every node, and the help desk answers tickets around the clock.";

describe("BL-AI-COST part 2b — a monthly limit is said, not hidden behind a fallback", () => {
  let fx: TwoTenantFixture;
  let tier: { cleanup: () => Promise<void> };
  const tag = `lim${Date.now().toString(36)}`;
  const actor = () => ({ userId: fx.orgA.userId, email: "a@test" });

  beforeEach(async () => {
    refunds.n = 0;
    fx = await createTwoTenants("ai-limit");
    tier = await createTierAndSubscribe({
      organizationId: fx.orgA.organizationId,
      slug: `lim-a-${tag}`,
      name: "Limit A",
      featureFlags: { aiAutoDraft: true, complianceMatrix: true },
      quotas: { aiTokensPerMonth: 0, aiRequestsPerMonth: 100 },
    });
  });

  afterEach(async () => {
    await tier.cleanup();
    await fx.cleanup();
  });

  it("Ask the Brain quotes its source and says the limit", async () => {
    await db.insert(knowledgeEntries).values({
      organizationId: fx.orgA.organizationId,
      kind: "capability",
      title: `Orbital debris tracking ${tag}`,
      body: `We built the ${tag} orbital debris tracking pipeline for NASA Goddard.`,
    });
    const res = await answerFromBrain({ organizationId: fx.orgA.organizationId, question: `What orbital debris tracking ${tag} work did we do?`, actor: actor() });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.view.extractive).toBe(true);
    expect(res.view.limit).toBe(LIMIT);
    expect(refunds.n).toBe(1);
  });

  it("Suggest graphics keeps the rule-based diagrams and says the limit", async () => {
    const [s] = await db
      .insert(proposalSections)
      .values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, kind: "technical", title: "Technical Approach", content: TEXT })
      .returning({ id: proposalSections.id });
    const res = await suggestSectionGraphics({ organizationId: fx.orgA.organizationId, sectionId: s!.id, actor: actor() });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fallback).toBe(true);
    expect(res.limit).toBe(LIMIT);
    expect(refunds.n).toBe(1);
  });

  it("the onboarding proposal is built from the registration and says the limit", async () => {
    await db
      .update(organizations)
      .set({ name: `Acme Orbital ${tag}`, primaryNaics: "541512", naicsList: ["541512"] })
      .where(eq(organizations.id, fx.orgA.organizationId));
    const res = await proposeOnboarding({ organizationId: fx.orgA.organizationId, actor: actor() });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fallback).toBe(true);
    expect(res.limit).toBe(LIMIT);
  });

  it("compliance auto-map returns the limit instead of 'no usable mappings'", async () => {
    await db.insert(proposalSections).values({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId, kind: "technical", title: "Technical Approach", content: TEXT });
    await db.insert(complianceItems).values({
      organizationId: fx.orgA.organizationId,
      proposalId: fx.orgA.proposalId,
      number: "L.1",
      category: "section_l",
      requirementText: "Describe the technical approach.",
    });
    const res = await computeComplianceAutoMap({ organizationId: fx.orgA.organizationId, proposalId: fx.orgA.proposalId });
    expect(res).toEqual({ ok: false, error: LIMIT, noAiCall: false });
  });
});
