/**
 * BL-PIPELINE-FLOW — the Pipeline page's lists beside the funnel: the
 * step each stage offers, and the first five per stage.
 */
import { describe, expect, it } from "vitest";
import type { OpportunityStage } from "@/db/schema";
import { firstPerStage, movedLabel, pipelineNextStep, pipelineSource, PIPELINE_STAGE_LIST_SIZE, type PipelineListRow } from "@/lib/pipeline-next";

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

describe("BL-PIPELINE-COLUMNS — the Source column", () => {
  it("names SAM.gov and links the notice, from the kept link or the notice id", () => {
    expect(pipelineSource({ source: "samgov", sourceUrl: "https://sam.gov/opp/abc12345/view", noticeId: "" })).toMatchObject({ label: "SAM.gov", href: "https://sam.gov/opp/abc12345/view" });
    expect(pipelineSource({ source: "samgov", sourceUrl: "", noticeId: "abc12345" })).toMatchObject({ label: "SAM.gov", href: "https://sam.gov/opp/abc12345/view" });
    expect(pipelineSource({ source: "samgov", sourceUrl: "", noticeId: "" })).toEqual({ label: "SAM.gov", href: null, title: "SAM.gov" });
  });

  it("names another portal by its address, linked; without a link, by its kind", () => {
    expect(pipelineSource({ source: "portal_email", sourceUrl: "https://www.bidnetdirect.com/x/1" })).toMatchObject({ label: "bidnetdirect.com", href: "https://www.bidnetdirect.com/x/1" });
    expect(pipelineSource({ source: "state", sourceUrl: "" })).toMatchObject({ label: "State portal", href: null });
    expect(pipelineSource({ source: "gsa_ebuy", sourceUrl: "https://www.ebuy.gsa.gov/rfq/1" })).toMatchObject({ label: "GSA eBuy", href: "https://www.ebuy.gsa.gov/rfq/1" });
  });

  it("says Uploaded document for an upload", () => {
    expect(pipelineSource({ source: "document" })).toMatchObject({ label: "Uploaded document", href: null });
  });

  it("names the person who entered it by hand, or says so without one", () => {
    expect(pipelineSource({ source: "manual", createdByName: "Dana Reyes" })).toMatchObject({ label: "Dana Reyes", title: "Entered by hand by Dana Reyes" });
    expect(pipelineSource({ source: "manual", createdByName: null })).toMatchObject({ label: "Entered by hand" });
    expect(pipelineSource({})).toMatchObject({ label: "Entered by hand" });
  });

  it("never links a link that is not http(s)", () => {
    expect(pipelineSource({ source: "commercial", sourceUrl: "javascript:alert(1)" })).toMatchObject({ label: "Commercial or prime portal", href: null });
  });
});
