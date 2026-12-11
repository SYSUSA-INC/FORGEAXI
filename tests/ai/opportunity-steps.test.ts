import { describe, expect, it } from "vitest";
import { answerMatrixLabel, opportunitySteps, reachedGroup, stageRollup, type StepSignals } from "@/lib/opportunity-steps";

/** BL-NAV-OPP-STEPS — which steps an opportunity shows at its stage, and each step's status. */
const base: StepSignals = {
  stage: "identified",
  overdue: false,
  overview: { agency: true, dueDate: true, owner: true },
  analysed: false,
  questions: 0,
  answered: 0,
  compliance: null,
  partners: { listed: 0, chosen: 0 },
  decision: null,
  scorecardSaved: false,
  competitors: 0,
  planStarted: false,
  hasProposal: false,
};
const DONE = { rows: 6, answered: 6 };
const of = (over: Partial<StepSignals>) => opportunitySteps({ ...base, ...over });
const keys = (over: Partial<StepSignals>) => of(over).shown.map((s) => s.key);
const status = (over: Partial<StepSignals>, key: string) => {
  const r = of(over);
  return [...r.shown, ...r.later].find((s) => s.key === key)?.status;
};

describe("opportunity steps", () => {
  it("shows only the steps up to the stage reached", () => {
    expect(keys({})).toEqual(["overview", "analysis", "capability", "questionnaire", "partners"]);
    expect(keys({ questions: 38, answered: 1 })).toEqual(["overview", "analysis", "capability", "questionnaire", "partners"]);
    // BL-COMPLIANCE-OPP b — a complete capability matrix alone no longer reaches Decide; both matrices do.
    expect(keys({ questions: 38, answered: 38 })).toEqual(["overview", "analysis", "capability", "questionnaire", "partners"]);
    expect(keys({ questions: 38, answered: 38, compliance: { rows: 6, answered: 5 } })).toEqual(["overview", "analysis", "capability", "compliance", "questionnaire", "partners"]);
    expect(keys({ questions: 38, answered: 38, compliance: DONE })).toEqual(["overview", "analysis", "capability", "compliance", "questionnaire", "partners", "scorecard", "decision"]);
    expect(keys({ stage: "qualification" }).slice(-2)).toEqual(["competitors", "similar"]);
    expect(keys({ stage: "capture" }).at(-1)).toBe("plan");
    expect(keys({ stage: "writing" }).at(-1)).toBe("develop");
    expect(keys({ stage: "submitted" }).at(-1)).toBe("deliver");
    expect(keys({ stage: "won" })).toHaveLength(12);
    expect(of({ stage: "lost" }).later).toEqual([]);
  });

  it("keeps the later steps, so their pages can still be shown when opened by address", () => {
    const r = of({});
    expect(r.reached).toBe("evaluate");
    expect(r.later.map((s) => s.key)).toEqual(["scorecard", "decision", "competitors", "similar", "plan", "develop", "deliver"]);
    expect(r.later.find((s) => s.key === "decision")).toMatchObject({ path: "evaluation", hash: "decision", group: "decide" });
  });

  it("closes a no-bid at the decision, and an unknown stage at Evaluate", () => {
    expect(reachedGroup("no_bid", false)).toBe("decide");
    expect(keys({ stage: "no_bid", decision: "no_go" }).at(-1)).toBe("decision");
    expect(reachedGroup("nonsense", false)).toBe("evaluate");
  });

  it("leaves the compliance matrix out until one exists, then places it after the capability matrix", () => {
    expect(keys({})).not.toContain("compliance");
    expect(keys({ compliance: { rows: 10, answered: 4 } })).toEqual(["overview", "analysis", "capability", "compliance", "questionnaire", "partners"]);
    expect(status({ compliance: { rows: 10, answered: 4 } }, "compliance")).toBe("partial");
    expect(status({ compliance: { rows: 10, answered: 10 } }, "compliance")).toBe("complete");
  });

  it("colours the Evaluate steps by what is done", () => {
    expect(status({}, "overview")).toBe("complete");
    const o = of({ overview: { agency: true, dueDate: false, owner: false } }).shown[0];
    expect(o).toMatchObject({ status: "partial", note: "Not set: response date, owner" });
    expect(status({}, "analysis")).toBe("not_started");
    expect(status({ analysed: true }, "analysis")).toBe("complete");
    expect(status({}, "capability")).toBe("not_started");
    expect(of({ questions: 38, answered: 1 }).shown[2]).toMatchObject({ status: "partial", note: "1 of 38 answered" });
    expect(status({ questions: 38, answered: 38 }, "capability")).toBe("complete");
  });

  it("colours Partners by the partners listed and the decision", () => {
    expect(status({}, "partners")).toBe("not_started");
    expect(status({ partners: { listed: 2, chosen: 0 } }, "partners")).toBe("partial");
    expect(status({ partners: { listed: 2, chosen: 1 } }, "partners")).toBe("complete");
    expect(status({ stage: "qualification", decision: "partner" }, "partners")).toBe("blocked");
    expect(status({ stage: "qualification", decision: "go" }, "partners")).toBe("reference");
  });

  it("offers Decide early only in Evaluate with no decision (owner decision 23, 2026-12-11)", () => {
    expect(of({}).decideEarly).toBe(true);
    expect(of({ questions: 4, answered: 1 }).decideEarly).toBe(true);
    // Complete matrices reach Decide: the Decision step is on the row already.
    expect(of({ questions: 2, answered: 2 }).decideEarly).toBe(true);
    expect(of({ questions: 2, answered: 2, compliance: DONE }).decideEarly).toBe(false);
    expect(of({ decision: "go" }).decideEarly).toBe(false);
    expect(of({ stage: "qualification" }).decideEarly).toBe(false);
    expect(of({ stage: "no_bid" }).decideEarly).toBe(false);
  });

  it("colours the Decide and Capture steps", () => {
    const at = { questions: 2, answered: 2, compliance: DONE };
    expect(status(at, "scorecard")).toBe("not_started");
    expect(status({ ...at, scorecardSaved: true }, "scorecard")).toBe("complete");
    expect(status(at, "decision")).toBe("not_started");
    expect(of({ stage: "qualification", decision: "go" }).shown.find((s) => s.key === "decision")).toMatchObject({ status: "complete", note: "Decided GO" });
    expect(status({ stage: "qualification" }, "competitors")).toBe("not_started");
    expect(status({ stage: "qualification", competitors: 2 }, "competitors")).toBe("complete");
    expect(status({ stage: "qualification" }, "similar")).toBe("reference");
    expect(status({}, "questionnaire")).toBe("reference");
  });

  it("colours Plan, Develop and Deliver by the plan, the draft and the stage", () => {
    expect(status({ stage: "capture" }, "plan")).toBe("not_started");
    expect(status({ stage: "capture", planStarted: true }, "plan")).toBe("partial");
    expect(status({ stage: "pre_proposal" }, "plan")).toBe("complete");
    expect(status({ stage: "pre_proposal" }, "develop")).toBe("not_started");
    expect(status({ stage: "writing", hasProposal: true }, "develop")).toBe("partial");
    expect(status({ stage: "submitted" }, "develop")).toBe("complete");
    expect(status({ stage: "submitted" }, "deliver")).toBe("complete");
    expect(status({ stage: "writing" }, "deliver")).toBe("not_started");
  });

  it("turns an unfinished step red once the response date has passed, and leaves finished and reference steps alone", () => {
    const r = of({ overdue: true, analysed: true, questions: 38, answered: 1 });
    expect(r.shown.map((s) => s.status)).toEqual(["complete", "complete", "blocked", "reference", "blocked"]);
    expect(r.shown[2].note).toBe("Overdue, the response date has passed: 1 of 38 answered");
    expect(status({ overdue: true, stage: "qualification" }, "similar")).toBe("reference");
  });

  it("sums each reached stage's steps into one dot for the lifecycle chevron", () => {
    expect(stageRollup(of({}).shown)).toEqual({ evaluate: "partial" });
    expect(stageRollup(of({ overview: { agency: false, dueDate: false, owner: false }, overdue: true }).shown)).toEqual({ evaluate: "blocked" });
    const done = { analysed: true, questions: 2, answered: 2, compliance: DONE, partners: { listed: 1, chosen: 1 } };
    expect(stageRollup(of(done).shown)).toEqual({ evaluate: "complete", decide: "not_started" });
    expect(stageRollup(of({ ...done, scorecardSaved: true }).shown)).toEqual({ evaluate: "complete", decide: "partial" });
    // Similar awards is a reference: Capture is complete on its competitors alone.
    expect(stageRollup(of({ ...done, stage: "capture", decision: "partner", scorecardSaved: true, competitors: 1 }).shown)).toEqual({ evaluate: "complete", decide: "complete", capture: "complete", plan: "not_started" });
  });

  it("names the Evaluate row's button with the count", () => {
    expect(answerMatrixLabel({ questions: 38, answered: 1 })).toBe("Answer capability matrix · 1 of 38");
  });
});
