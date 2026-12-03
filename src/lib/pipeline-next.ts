import type { OpportunityStage } from "@/db/schema";
import { canonicalStage } from "@/lib/opportunity-types";

/**
 * BL-PIPELINE-FLOW (owner, 2026-12-03, decision 2: "Next step on every
 * stage") — the button beside each opportunity listed on the Pipeline
 * page, and the stage it moves the opportunity to. Submitted has no
 * move: its outcome is recorded on the opportunity (won, lost or no
 * bid), so its button opens it. Closed stages have none.
 */
export type PipelineNextStep =
  | { kind: "move"; to: OpportunityStage; label: string }
  | { kind: "open"; label: string }
  | null;

const NEXT: Partial<Record<OpportunityStage, { to: OpportunityStage; label: string }>> = {
  identified: { to: "sources_sought", label: "Move to Evaluate" },
  sources_sought: { to: "qualification", label: "Move to Qualify" },
  qualification: { to: "capture", label: "Move to Capture" },
  capture: { to: "pre_proposal", label: "Move to Develop" },
  pre_proposal: { to: "submitted", label: "Mark submitted" },
};

export function pipelineNextStep(stage: OpportunityStage): PipelineNextStep {
  const s = canonicalStage(stage);
  if (s === "submitted") return { kind: "open", label: "Record outcome" };
  const n = NEXT[s];
  return n ? { kind: "move", ...n } : null;
}

/** How many opportunities each stage lists beside the funnel (decision 3: "First 5, then 'See all'"). */
export const PIPELINE_STAGE_LIST_SIZE = 5;

export type PipelineListRow = {
  id: string;
  title: string;
  agency: string;
  stage: OpportunityStage;
  responseDueDate: string | null;
  createdAt: Date;
};

/**
 * The first rows of each stage: soonest due first (no date last), then
 * newest. An opportunity just added from Scout (`pinId`) leads its stage
 * so the person sees where it landed.
 */
export function firstPerStage(rows: PipelineListRow[], pinId: string | null, size = PIPELINE_STAGE_LIST_SIZE): Map<OpportunityStage, PipelineListRow[]> {
  const sorted = [...rows].sort((a, b) => {
    if (pinId && (a.id === pinId) !== (b.id === pinId)) return a.id === pinId ? -1 : 1;
    const ad = a.responseDueDate ? Date.parse(a.responseDueDate) : NaN;
    const bd = b.responseDueDate ? Date.parse(b.responseDueDate) : NaN;
    const aHas = !Number.isNaN(ad);
    const bHas = !Number.isNaN(bd);
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas && ad !== bd) return ad - bd;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
  const out = new Map<OpportunityStage, PipelineListRow[]>();
  for (const r of sorted) {
    const key = canonicalStage(r.stage);
    const list = out.get(key) ?? [];
    if (list.length < size) {
      list.push(r);
      out.set(key, list);
    }
  }
  return out;
}
