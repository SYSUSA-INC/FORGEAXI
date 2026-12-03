/**
 * BL-PIPELINE-FLOW — the Pipeline page's lists beside the funnel: the
 * step each stage offers, and the first five per stage.
 */
import { describe, expect, it } from "vitest";
import type { OpportunityStage } from "@/db/schema";
import { firstPerStage, movedLabel, pipelineNextStep, PIPELINE_STAGE_LIST_SIZE, type PipelineListRow } from "@/lib/pipeline-next";

describe("BL-PIPELINE-FLOW — the next step on every stage", () => {
  it("moves one stage down the funnel, with the owner's button names", () => {
    expect(pipelineNextStep("identified")).toEqual({ kind: "move", to: "sources_sought", label: "Move to Evaluate" });
    expect(pipelineNextStep("sources_sought")).toEqual({ kind: "move", to: "qualification", label: "Move to Qualify" });
    expect(pipelineNextStep("qualification")).toMatchObject({ to: "capture" });
    expect(pipelineNextStep("capture")).toMatchObject({ to: "pre_proposal" });
    expect(pipelineNextStep("pre_proposal")).toMatchObject({ to: "submitted" });
    // The old "writing" stage is Developed.
    expect(pipelineNextStep("writing")).toMatchObject({ to: "submitted" });
  });

  it("opens a submitted one to record its outcome; closed stages have no step", () => {
    expect(pipelineNextStep("submitted")).toEqual({ kind: "open", label: "Record outcome" });
    for (const s of ["won", "lost", "no_bid"] as OpportunityStage[]) expect(pipelineNextStep(s)).toBeNull();
  });
});

describe("BL-PIPELINE-FLOW — the label after a move", () => {
  it("names the stage the row now sits in", () => {
    expect(movedLabel("sources_sought")).toBe("Moved to Evaluate");
    expect(movedLabel("qualification")).toBe("Moved to Qualify");
    expect(movedLabel("identified")).toBeNull();
  });
});

describe("BL-PIPELINE-FLOW — the first five per stage", () => {
  const at = (d: string) => new Date(d);
  const row = (id: string, stage: OpportunityStage, due: string | null, created = "2026-12-01"): PipelineListRow => ({ id, title: id, agency: "", stage, responseDueDate: due, createdAt: at(created) });

  it("lists soonest due first, no date last, newest first among equals, at most five", () => {
    const rows = [
      row("none-old", "identified", null, "2026-11-01"),
      row("none-new", "identified", null, "2026-11-20"),
      row("late", "identified", "2027-02-01T00:00:00.000Z"),
      row("soon", "identified", "2026-12-10T00:00:00.000Z"),
      row("mid", "identified", "2027-01-01T00:00:00.000Z"),
      row("mid2", "identified", "2027-01-05T00:00:00.000Z"),
      row("other", "capture", null),
    ];
    const lists = firstPerStage(rows, []);
    expect(lists.get("identified")!.map((r) => r.id)).toEqual(["soon", "mid", "mid2", "late", "none-new"]);
    expect(lists.get("identified")).toHaveLength(PIPELINE_STAGE_LIST_SIZE);
    expect(lists.get("capture")!.map((r) => r.id)).toEqual(["other"]);
  });

  it("puts the one just added first in its stage, and folds Writing into Developed", () => {
    const rows = [row("a", "identified", "2026-12-10T00:00:00.000Z"), row("added", "identified", null), row("w", "writing", null)];
    expect(firstPerStage(rows, ["added"]).get("identified")!.map((r) => r.id)).toEqual(["added", "a"]);
    expect(firstPerStage(rows, [null]).get("pre_proposal")!.map((r) => r.id)).toEqual(["w"]);
  });
});
