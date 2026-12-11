/**
 * BL-NAV-LIFECYCLE phase 2a — the Evaluate decision's pure rules: what a
 * GO / NO-GO / PARTNER needs, where it takes the opportunity, its note,
 * and the Evaluate list's filters.
 */
import { describe, expect, it } from "vitest";
import {
  checkDecision,
  daysLeft,
  DECISION_STAGE,
  decisionNote,
  BYPASS_REASON_MIN,
  checkBypass,
  complianceComplete,
  decisionGaps,
  filtersFor,
  matrixComplete,
  evaluateFilter,
  matchesEvaluateFilter,
  NO_GO_REASON_MIN,
} from "@/lib/opportunity-decision";

describe("checkDecision", () => {
  it("takes GO and PARTNER with or without a note", () => {
    expect(checkDecision({ decision: "go" })).toEqual({ ok: true, decision: "go", category: "", reason: "" });
    expect(checkDecision({ decision: "partner", reason: "  need a cleared SOC  ", category: "price" })).toEqual({ ok: true, decision: "partner", category: "", reason: "need a cleared SOC" });
  });

  it("refuses anything that isn't one of the three, including object keys", () => {
    for (const d of ["", "advance", "toString", "__proto__", "constructor"]) expect(checkDecision({ decision: d }).ok).toBe(false);
  });

  it("needs a NO-GO category and a reason in the team's own words", () => {
    const words = "The incumbent has held it for ten years.";
    expect(checkDecision({ decision: "no_go", reason: words })).toEqual({ ok: false, error: "Choose why it's a NO-GO." });
    expect(checkDecision({ decision: "no_go", category: "nonsense", reason: words }).ok).toBe(false);
    const short = checkDecision({ decision: "no_go", category: "competition", reason: "x".repeat(NO_GO_REASON_MIN - 1) });
    expect(short.ok).toBe(false);
    expect(checkDecision({ decision: "no_go", category: "competition", reason: `  ${words}  ` })).toEqual({ ok: true, decision: "no_go", category: "competition", reason: words });
  });

  it("caps a reason's length", () => {
    const r = checkDecision({ decision: "go", reason: "a".repeat(5000) });
    expect(r.ok && r.reason.length).toBe(4000);
  });
});

describe("where a decision takes the opportunity", () => {
  it("GO and PARTNER go to Capture (Qualified), NO-GO closes it", () => {
    expect(DECISION_STAGE).toEqual({ go: "qualification", partner: "qualification", no_go: "no_bid" });
  });

  it("leaves a readable note", () => {
    expect(decisionNote({ decision: "no_go", category: "timing", reason: "Due in three days with no draft." })).toBe("Decision: NO-GO. Reason: Not enough time. Due in three days with no draft.");
    expect(decisionNote({ decision: "go", category: "", reason: "" })).toBe("Decision: GO.");
  });
});

describe("the Evaluate list", () => {
  it("says what a row still needs", () => {
    // BL-NAV-DECIDE — the steps before a decision that are not complete.
    const done = { rows: 6, answered: 6 };
    expect(decisionGaps({ analysed: false, questions: 0, answered: 0, compliance: done })).toEqual(["The analysis has not been run", "The capability matrix has not been built"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 9, compliance: done })).toEqual(["1 of 10 required capability has no answer in the capability matrix"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 3, compliance: done })).toEqual(["7 of 10 required capabilities have no answer in the capability matrix"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 10, compliance: done })).toEqual([]);
    // BL-COMPLIANCE-OPP b — the compliance matrix is a step before the decision too.
    expect(decisionGaps({ analysed: true, questions: 10, answered: 10, compliance: null })).toEqual(["The compliance matrix has not been built"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 10, compliance: { rows: 0, answered: 0 } })).toEqual(["The compliance matrix has not been built"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 10, compliance: { rows: 6, answered: 5 } })).toEqual(["1 of 6 compliance item has no answer"]);
    expect(decisionGaps({ analysed: true, questions: 10, answered: 8, compliance: { rows: 6, answered: 2 } })).toEqual(["2 of 10 required capabilities have no answer in the capability matrix", "4 of 6 compliance items have no answer"]);
  });

  it("asks for a justification only when a step is missing", () => {
    expect(checkBypass([], undefined)).toEqual({ ok: true, bypassReason: "" });
    expect(checkBypass([], "ignored")).toEqual({ ok: true, bypassReason: "" });
    const refused = checkBypass(["The analysis has not been run"], "too short");
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toContain("The analysis has not been run");
    const why = "  The response is due tomorrow and we know this customer.  ";
    expect(why.trim().length).toBeGreaterThanOrEqual(BYPASS_REASON_MIN);
    expect(checkBypass(["The analysis has not been run"], why)).toEqual({ ok: true, bypassReason: why.trim() });
  });

  it("offers each page its own filters", () => {
    expect(filtersFor("evaluate").map((f) => f.key)).toEqual(["all", "needs_analysis", "needs_matrix", "needs_compliance"]);
    // Both matrices built with every row answered: that is what moves an opportunity to Decide (BL-COMPLIANCE-OPP b).
    const done = { rows: 6, answered: 6 };
    expect([matrixComplete({ questions: 0, answered: 0, compliance: done }), matrixComplete({ questions: 10, answered: 9, compliance: done }), matrixComplete({ questions: 10, answered: 10, compliance: done })]).toEqual([false, false, true]);
    expect([null, { rows: 0, answered: 0 }, { rows: 6, answered: 5 }].map((compliance) => matrixComplete({ questions: 10, answered: 10, compliance }))).toEqual([false, false, false]);
    expect([complianceComplete(null), complianceComplete({ rows: 6, answered: 5 }), complianceComplete(done)]).toEqual([false, false, true]);
    expect(filtersFor("decide").map((f) => f.key)).toEqual(["all", "needs_analysis", "ready"]);
  });

  it("filters by what is missing", () => {
    const none = { analysed: false, matrixBuilt: false, complianceDone: false };
    const both = { analysed: true, matrixBuilt: true, complianceDone: false };
    const analysedOnly = { analysed: true, matrixBuilt: false, complianceDone: true };
    expect([none, both, analysedOnly].filter((r) => matchesEvaluateFilter(r, "needs_compliance"))).toEqual([none, both]);
    expect(evaluateFilter("ready")).toBe("ready");
    expect(evaluateFilter("bogus")).toBe("all");
    expect(evaluateFilter(undefined)).toBe("all");
    expect([none, both, analysedOnly].filter((r) => matchesEvaluateFilter(r, "needs_analysis"))).toEqual([none]);
    expect([none, both, analysedOnly].filter((r) => matchesEvaluateFilter(r, "needs_matrix"))).toEqual([none, analysedOnly]);
    expect([none, both, analysedOnly].filter((r) => matchesEvaluateFilter(r, "ready"))).toEqual([both]);
    expect([none, both, analysedOnly].filter((r) => matchesEvaluateFilter(r, "all"))).toHaveLength(3);
  });

  it("counts the days left", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    expect(daysLeft("2026-11-10T12:00:00Z", now)).toBe(4);
    expect(daysLeft("2026-11-05T12:00:00Z", now)).toBe(-1);
    expect(daysLeft(null, now)).toBeNull();
    expect(daysLeft("not a date", now)).toBeNull();
  });
});
