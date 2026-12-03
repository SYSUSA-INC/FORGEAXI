/**
 * BL-AIP-7c — the AI Engine control panel, pure parts, plus the
 * class-valued feature override in the router.
 */

import { describe, expect, it } from "vitest";
import { applyAiBudget, burnDown, capRefusalMessage, diffCaps, featureCapFor, featureRoutingRows, personCapFor, sanitizeBudget, sanitizeCaps, usageAlertText, usageThresholdsReached } from "@/lib/ai-control";
import { AI_FEATURES } from "@/lib/ai-features";
import { resolveModelForFeature } from "@/lib/ai-routing";

const quotas = { aiRequestsPerMonth: 1000, aiTokensPerMonth: 2_000_000, seatsIncluded: 5, storageGb: 10, proposalsPerMonth: 0 };

describe("sanitizeBudget / applyAiBudget", () => {
  it("keeps only values that lower the tier cap", () => {
    expect(sanitizeBudget({ tokensPerMonth: 500_000, requestsPerMonth: 200 }, quotas)).toEqual({
      tokensPerMonth: 500_000,
      requestsPerMonth: 200,
    });
    // At or above the cap, negative, zero, junk: cleared.
    expect(sanitizeBudget({ tokensPerMonth: 2_000_000, requestsPerMonth: 5_000 }, quotas)).toEqual({});
    expect(sanitizeBudget({ tokensPerMonth: -1, requestsPerMonth: 0 }, quotas)).toEqual({});
    expect(sanitizeBudget({ tokensPerMonth: "abc", requestsPerMonth: "150.9" }, quotas)).toEqual({ requestsPerMonth: 150 });
    // An unlimited tier accepts any positive budget.
    expect(sanitizeBudget({ tokensPerMonth: 9_000_000 }, { ...quotas, aiTokensPerMonth: 0 })).toEqual({
      tokensPerMonth: 9_000_000,
    });
  });

  it("only lowers the effective quotas", () => {
    expect(applyAiBudget(quotas, { tokensPerMonth: 500_000 })).toMatchObject({
      aiTokensPerMonth: 500_000,
      aiRequestsPerMonth: 1000,
      seatsIncluded: 5,
    });
    expect(applyAiBudget(quotas, { tokensPerMonth: 5_000_000, requestsPerMonth: 2_000 })).toEqual(quotas);
    expect(applyAiBudget({ ...quotas, aiTokensPerMonth: 0 }, { tokensPerMonth: 100 })).toMatchObject({
      aiTokensPerMonth: 100,
    });
    expect(applyAiBudget(quotas, null)).toEqual(quotas);
    expect(applyAiBudget(quotas, {})).toEqual(quotas);
  });
});

describe("burnDown", () => {
  // 2026-09-16 12:00 UTC: 15.5 days elapsed of 30.
  const now = new Date("2026-09-16T12:00:00Z");

  it("projects the month from the pace so far and names the day the cap is reached", () => {
    const b = burnDown({ used: 310_000, cap: 600_000, now });
    expect(b).toMatchObject({ used: 310_000, cap: 600_000, percent: 51.7, dayOfMonth: 16, daysInMonth: 30 });
    expect(b.perDay).toBeCloseTo(20_000, 5);
    expect(b.projected).toBe(600_000);
    expect(b.capDay).toBe(30);
    expect(b.status).toBe("approaching");
  });

  it("is healthy when the cap is out of reach this month, at cap when used up, unlimited without a cap", () => {
    expect(burnDown({ used: 155_000, cap: 600_000, now })).toMatchObject({ capDay: null, status: "healthy", projected: 300_000 });
    expect(burnDown({ used: 600_000, cap: 600_000, now })).toMatchObject({ capDay: null, status: "at_cap", percent: 100 });
    expect(burnDown({ used: 5, cap: 0, now })).toMatchObject({ percent: null, capDay: null, status: "unlimited" });
    // 80 % used is "approaching" even if the pace would not reach the cap.
    expect(burnDown({ used: 480_000, cap: 600_000, now: new Date("2026-09-29T00:00:00Z") }).status).toBe("approaching");
    // First minutes of the month: the pace is the use so far.
    expect(burnDown({ used: 10, cap: 100, now: new Date("2026-10-01T00:00:00Z") })).toMatchObject({ perDay: 10, projected: 310 });
  });
});

describe("featureRoutingRows + class-valued overrides", () => {
  it("routes a class override through the provider table and keeps a pinned model literal", () => {
    const rows = featureRoutingRows({ section_draft: "fast", proposal_scan: "claude-opus-5" }, "anthropic");
    expect(rows).toHaveLength(Object.keys(AI_FEATURES).length);
    const draft = rows.find((r) => r.feature === "section_draft")!;
    expect(draft).toMatchObject({
      defaultClass: "strong",
      override: { kind: "class", cls: "fast" },
      effectiveClass: "fast",
      source: "tenant_feature_class",
    });
    expect(draft.effectiveModel).toBe(resolveModelForFeature({ feature: "knowledge_classify", provider: "anthropic" }).model);
    const scan = rows.find((r) => r.feature === "proposal_scan")!;
    expect(scan).toMatchObject({ override: { kind: "model", model: "claude-opus-5" }, effectiveModel: "claude-opus-5", source: "tenant_feature" });
    const brief = rows.find((r) => r.feature === "opportunity_brief")!;
    expect(brief).toMatchObject({ override: null, effectiveClass: "standard", source: "provider_table" });
  });

  it("falls back to the provider default when the class has no model (stub provider)", () => {
    expect(resolveModelForFeature({ feature: "section_draft", provider: "stub", tenantOverrides: { section_draft: "fast" } })).toEqual({
      model: null,
      modelClass: "fast",
      source: "none",
    });
    expect(featureRoutingRows(null, "stub").every((r) => r.effectiveModel === null && r.override === null)).toBe(true);
  });
});

describe("BL-AI-COST part 2 — request caps per person and per feature", () => {
  const allowed = { people: new Set(["u1", "u2"]) };

  it("keeps whole positive caps for members and known features only", () => {
    expect(
      sanitizeCaps(
        { everyone: "50", people: { u1: 10.7, u2: 0, stranger: 5 }, features: { section_chat: 20, nope: 3, section_draft: "x" } },
        allowed,
      ),
    ).toEqual({ everyone: 50, people: { u1: 10 }, features: { section_chat: 20 } });
    expect(sanitizeCaps({ everyone: null, people: { u1: null }, features: {} }, allowed)).toEqual({});
  });

  it("a person's own cap replaces the cap for everyone; no person, no cap", () => {
    const caps = { everyone: 5, people: { u1: 50 }, features: { section_chat: 9 } };
    expect(personCapFor(caps, "u1")).toBe(50);
    expect(personCapFor(caps, "u2")).toBe(5);
    expect(personCapFor(caps, null)).toBeNull();
    expect(personCapFor({}, "u1")).toBeNull();
    expect(featureCapFor(caps, "section_chat")).toBe(9);
    expect(featureCapFor(caps, "section_draft")).toBeNull();
    expect(featureCapFor(undefined, "section_chat")).toBeNull();
  });

  it("reports each changed cap with before and after", () => {
    expect(
      diffCaps({ everyone: 5, people: { u1: 10 }, features: { a: 1 } }, { people: { u1: 12, u2: 3 }, features: { a: 1 } }),
    ).toEqual({
      people: [
        { key: "everyone", from: 5, to: null },
        { key: "u1", from: 10, to: 12 },
        { key: "u2", from: null, to: 3 },
      ],
      features: [],
    });
    expect(diffCaps(undefined, {})).toEqual({ people: [], features: [] });
  });

  it("tells the person which limit it was and when it resets", () => {
    const now = new Date(Date.UTC(2026, 11, 2));
    expect(capRefusalMessage({ kind: "person", cap: 1200, now })).toBe(
      "You have used your 1,200 AI requests for December, the monthly limit your company admin set for you. It resets on 1 January; a company admin can change it on Settings → AI Engine.",
    );
    expect(capRefusalMessage({ kind: "feature", cap: 3, featureLabel: "Section chat", now })).toContain(
      "Section chat has used its 3 AI requests for December",
    );
  });
});

describe("BL-AI-COST part 3 — usage warnings", () => {
  it("is due from 80% of a cap, both at the cap, never when unlimited", () => {
    expect(usageThresholdsReached(799, 1000)).toEqual([]);
    expect(usageThresholdsReached(800, 1000)).toEqual([80]);
    expect(usageThresholdsReached(1000, 1000)).toEqual([80, 100]);
    expect(usageThresholdsReached(5000, 0)).toEqual([]);
  });

  it("says what was used, of what, and when it resets", () => {
    const now = new Date(Date.UTC(2026, 11, 3));
    const near = usageAlertText({ metric: "requests", threshold: 80, used: 400, cap: 500, orgName: "Harbor Point", now });
    expect(near.subject).toBe("Harbor Point has used 80% of its monthly AI requests");
    expect(near.body).toContain("400 of its 500 AI requests for December");
    const done = usageAlertText({ metric: "tokens", threshold: 100, used: 2_000_000, cap: 2_000_000, orgName: "Harbor Point", now });
    expect(done.subject).toBe("Harbor Point has reached its monthly limit of AI tokens");
    expect(done.body).toContain("paused for everyone until 1 January");
  });
});
