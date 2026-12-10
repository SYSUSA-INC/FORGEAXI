import { describe, expect, it } from "vitest";
import { LIFECYCLE, lifecycleForOpportunity, lifecycleForProposal, lifecycleIndex, lifecycleStage, pipelineHrefForStage } from "@/lib/lifecycle";
import { STAGES } from "@/lib/opportunity-types";

/** BL-NAV-LIFECYCLE — the stages (eight since BL-NAV-DECIDE), their pages, and where a pursuit sits. */
describe("lifecycle", () => {
  it("has the eight stages in the owner's order, each a page under /pipeline", () => {
    expect(LIFECYCLE.map((s) => s.label)).toEqual(["Identify", "Evaluate", "Decide", "Capture", "Plan", "Develop", "Deliver", "Measure"]);
    for (const s of LIFECYCLE) {
      expect(s.href).toBe(`/pipeline/${s.key}`);
      expect(s.description.length).toBeGreaterThan(20);
    }
    expect(lifecycleIndex("decide")).toBe(2);
    expect(lifecycleIndex("plan")).toBe(4);
    expect(lifecycleStage("deliver")?.label).toBe("Deliver");
    expect(lifecycleStage("nonsense")).toBeNull();
  });

  it("covers every pipeline stage exactly once across the stage pages, Identify listing none", () => {
    // BL-NAV-DECIDE — Evaluate and Decide share their pipeline stages; the capability matrix separates them.
    expect(lifecycleStage("decide")?.lists).toEqual(lifecycleStage("evaluate")?.lists);
    expect([lifecycleStage("evaluate")?.matrix, lifecycleStage("decide")?.matrix]).toEqual(["without", "with"]);
    expect(LIFECYCLE.filter((s) => s.matrix).map((s) => s.key)).toEqual(["evaluate", "decide"]);
    const listed = LIFECYCLE.filter((s) => s.key !== "decide").flatMap((s) => s.lists);
    expect(new Set(listed).size).toBe(listed.length);
    const all = [...STAGES.map((s) => s.key), "writing"];
    for (const key of all) expect(listed).toContain(key);
    expect(lifecycleStage("identify")?.lists).toEqual([]);
  });

  it("maps every opportunity stage, the merged writing stage included", () => {
    // An identified opportunity is waiting in Evaluate; Identify itself holds no list.
    expect(lifecycleForOpportunity("identified")).toBe("evaluate");
    expect(lifecycleForOpportunity("sources_sought")).toBe("evaluate");
    // BL-NAV-DECIDE — with its capability matrix complete it is under Decide; later stages do not look at the matrix.
    expect(lifecycleForOpportunity("identified", true)).toBe("decide");
    expect(lifecycleForOpportunity("sources_sought", true)).toBe("decide");
    expect(lifecycleForOpportunity("qualification", true)).toBe("capture");
    expect(lifecycleForOpportunity("won", true)).toBe("measure");
    expect(lifecycleForOpportunity("qualification")).toBe("capture");
    expect(lifecycleForOpportunity("capture")).toBe("plan");
    expect(lifecycleForOpportunity("pre_proposal")).toBe("develop");
    expect(lifecycleForOpportunity("writing")).toBe("develop");
    expect(lifecycleForOpportunity("submitted")).toBe("deliver");
    for (const closed of ["won", "lost", "no_bid"]) expect(lifecycleForOpportunity(closed)).toBe("measure");
    expect(lifecycleForOpportunity("something-new")).toBe("identify");
  });

  it("maps every proposal stage", () => {
    for (const s of ["draft", "pink_team", "red_team", "gold_team"]) expect(lifecycleForProposal(s)).toBe("develop");
    for (const s of ["white_gloves", "submitted"]) expect(lifecycleForProposal(s)).toBe("deliver");
    for (const s of ["awarded", "lost", "no_bid", "archived"]) expect(lifecycleForProposal(s)).toBe("measure");
  });
});

describe("BL-STAB-14b item 3 — pipelineHrefForStage", () => {
  it("sends each stored stage to its lifecycle page, not the older list", () => {
    expect(pipelineHrefForStage("identified")).toBe("/pipeline");
    expect(pipelineHrefForStage("sources_sought")).toBe("/pipeline");
    expect(pipelineHrefForStage("qualification")).toBe("/pipeline/capture");
    expect(pipelineHrefForStage("capture")).toBe("/pipeline/plan");
    expect(pipelineHrefForStage("pre_proposal")).toBe("/pipeline/develop");
    expect(pipelineHrefForStage("writing")).toBe("/pipeline/develop");
    expect(pipelineHrefForStage("submitted")).toBe("/pipeline/deliver");
    expect(pipelineHrefForStage("won")).toBe("/pipeline/measure");
    expect(pipelineHrefForStage("no_bid")).toBe("/pipeline/measure");
  });
  it("keeps Expired on the full list, and anything unknown on the Pipeline page", () => {
    expect(pipelineHrefForStage("expired")).toBe("/opportunities?stage=expired");
    expect(pipelineHrefForStage("nonsense")).toBe("/pipeline");
  });
});
