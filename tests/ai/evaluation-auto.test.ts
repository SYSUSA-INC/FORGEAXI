/**
 * BL-EVAL-AUTO (owner, 2026-12-11, "Four from matrix") — the scorecard's
 * calculated values, and which hand-set scores need a reason. Pure.
 */
import { describe, expect, it } from "vitest";
import {
  changedFromAuto,
  computeAutoScores,
  effectiveScores,
  medianAmount,
  opportunityValue,
  relationshipScore,
  sizeScore,
  type AutoScores,
} from "@/lib/evaluation-auto";

const q = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i}` }));
const a = (value: "have_proven" | "have_unproven" | "partial" | "gap_partner" | "gap_none" | "na") => ({ value });

describe("BL-EVAL-AUTO — scores from the matrix", () => {
  const base = { agency: "", valueLow: "", valueHigh: "", pastPerformance: [], wonAwardValues: [] };

  it("strategic fit, competitive posture and resource availability read the answered, applicable rows", () => {
    const s = computeAutoScores({
      ...base,
      questions: q(6),
      answers: { q0: a("have_proven"), q1: a("have_unproven"), q2: a("partial"), q3: a("gap_partner"), q4: a("na") },
    });
    // 4 applicable (q4 N/A, q5 unanswered): 2 Yes, 1 proven, 1 needs a partner.
    expect(s.strategicFit).toEqual({ value: 50, basis: "2 of 4 answered capabilities answered Yes" });
    expect(s.competitivePosture.value).toBe(25);
    expect(s.resourceAvailability.value).toBe(75);
  });

  it("nothing answered: those three are not calculated", () => {
    const s = computeAutoScores({ ...base, questions: q(3), answers: { q0: a("na") } });
    expect(s.strategicFit.value).toBeNull();
    expect(s.competitivePosture.value).toBeNull();
    expect(s.resourceAvailability.value).toBeNull();
  });

  it("customer relationship counts past performance with the same agency", () => {
    const pp = [
      { customer: "Department of the Navy", value: "" },
      { customer: "NAVY", value: "" },
      { customer: "US Army", value: "" },
    ];
    const s = computeAutoScores({ ...base, questions: [], answers: {}, agency: "Department of the Navy", pastPerformance: pp });
    expect(s.customerRelationship.value).toBe(75);
    expect(s.customerRelationship.basis).toContain("2 past-performance records");
    expect(computeAutoScores({ ...base, questions: [], answers: {}, pastPerformance: pp }).customerRelationship.value).toBeNull();
    expect([0, 1, 2, 3, 9].map(relationshipScore)).toEqual([0, 50, 75, 100, 100]);
  });

  it("financial attractiveness compares the value with the usual contract", () => {
    expect(opportunityValue("$1M", "$3M")).toBe(2_000_000);
    expect(opportunityValue("", "750k")).toBe(750_000);
    expect(opportunityValue("", "")).toBeNull();
    expect(medianAmount([3, 1, 2, 0])).toBe(2);
    expect(medianAmount([])).toBeNull();
    expect(sizeScore(2, 1)).toBe(100);
    expect(sizeScore(4, 1)).toBe(60);
    expect(sizeScore(1, 8)).toBe(20);
    expect(sizeScore(16, 1)).toBe(0);
    const s = computeAutoScores({
      ...base,
      questions: [],
      answers: {},
      valueHigh: "$8M",
      pastPerformance: [{ customer: "x", value: "$1M" }],
      wonAwardValues: ["$2M", "$3M"],
    });
    // Usual is the median of 1M, 2M, 3M = 2M; 8M is four times: 60.
    expect(s.financialAttractiveness.value).toBe(60);
    expect(computeAutoScores({ ...base, questions: [], answers: {}, valueHigh: "$8M" }).financialAttractiveness.value).toBeNull();
  });
});

describe("BL-EVAL-AUTO — hand-set scores", () => {
  const auto: AutoScores = {
    strategicFit: { value: 50, basis: "" },
    customerRelationship: { value: null, basis: "" },
    competitivePosture: { value: 25, basis: "" },
    resourceAvailability: { value: 75, basis: "" },
    financialAttractiveness: { value: 60, basis: "" },
  };
  const scores = { strategicFit: 50, customerRelationship: 10, competitivePosture: 40, resourceAvailability: 75, financialAttractiveness: 90 };

  it("a score off its calculated value needs a reason, unless already set by hand at that value", () => {
    expect(changedFromAuto(scores, auto, {})).toEqual(["competitivePosture", "financialAttractiveness"]);
    const manual = { financialAttractiveness: { value: 90, auto: 60, reason: "Strategic", at: "", byUserId: "u" } };
    expect(changedFromAuto(scores, auto, manual)).toEqual(["competitivePosture"]);
  });

  it("a hand-set score stays; the others follow the calculation; uncalculated keeps the saved value", () => {
    const manual = { competitivePosture: { value: 40, auto: 25, reason: "We know the incumbent", at: "", byUserId: "u" } };
    const saved = { strategicFit: 10, customerRelationship: 33, competitivePosture: 40, resourceAvailability: 10, financialAttractiveness: 10 };
    expect(effectiveScores(saved, auto, manual)).toEqual({
      strategicFit: 50,
      customerRelationship: 33,
      competitivePosture: 40,
      resourceAvailability: 75,
      financialAttractiveness: 60,
    });
  });
});
