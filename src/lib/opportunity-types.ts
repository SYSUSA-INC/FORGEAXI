import type { OpportunityStage } from "@/db/schema";
import { THEME } from "@/lib/theme-colors";

/**
 * BL-STAB-14b item 2 / BL-NAV-LIFECYCLE phase 9 (owner, 2026-12-10:
 * "Identify and Evaluate") — every screen shows the lifecycle's names.
 * The stored keys are unchanged. `shortLabel` is the stage's step on the
 * lifecycle (Decide, step 3, shares `sources_sought` with Evaluate and
 * is shown where the capability matrix is known to be complete).
 */
export const STAGES: {
  key: OpportunityStage;
  label: string;
  shortLabel: string;
  phase: "capture" | "proposal" | "closed";
  color: string;
}[] = [
  {
    key: "identified",
    label: "Identify",
    shortLabel: "1",
    phase: "capture",
    color: THEME.cobaltLight,
  },
  {
    key: "sources_sought",
    label: "Evaluate",
    shortLabel: "2",
    phase: "capture",
    color: THEME.cobaltLight,
  },
  {
    key: "qualification",
    label: "Capture",
    shortLabel: "4",
    phase: "capture",
    color: THEME.cobalt,
  },
  {
    key: "capture",
    label: "Plan",
    shortLabel: "5",
    phase: "capture",
    color: THEME.green,
  },
  {
    key: "pre_proposal",
    label: "Develop",
    shortLabel: "6",
    phase: "proposal",
    color: THEME.indigo,
  },
  {
    key: "submitted",
    label: "Submitted",
    shortLabel: "7",
    phase: "proposal",
    color: THEME.plumDeep,
  },
  {
    key: "won",
    label: "Won",
    shortLabel: "W",
    phase: "closed",
    color: THEME.green,
  },
  {
    key: "lost",
    label: "Lost",
    shortLabel: "L",
    phase: "closed",
    color: THEME.red,
  },
  {
    key: "no_bid",
    label: "No bid",
    shortLabel: "NB",
    phase: "closed",
    color: THEME.subtle,
  },
];

/**
 * BL-PIPE-STAGES (owner, 2026-10-24) — the stages read as the reference
 * funnel: Identified · Evaluated · Qualified · Captured · Developed ·
 * Submitted · Closed-Won · Archived (renamed to the lifecycle's names by
 * BL-STAB-14b item 2, 2026-12-10). The stored keys are unchanged, so
 * the API, stage history and imports keep working. "writing" merged
 * into "pre_proposal" (Developed): migration 0134 moved the rows, the
 * enum value stays, and `canonicalStage` folds any straggler.
 */
export function canonicalStage(stage: OpportunityStage): OpportunityStage {
  return stage === "writing" ? "pre_proposal" : stage;
}

export const STAGE_LABELS = {
  ...Object.fromEntries(STAGES.map((s) => [s.key, s.label])),
  writing: "Develop",
} as Record<OpportunityStage, string>;

export const STAGE_COLORS = {
  ...Object.fromEntries(STAGES.map((s) => [s.key, s.color])),
  writing: STAGES.find((s) => s.key === "pre_proposal")!.color,
} as Record<OpportunityStage, string>;

export const CONTRACT_TYPES = [
  "",
  "FFP",
  "T&M",
  "CPFF",
  "CPIF",
  "CPAF",
  "IDIQ",
  "BPA",
  "Other",
];

export const SET_ASIDES = [
  "",
  "Full & Open",
  "Small Business",
  "8(a)",
  "SDVOSB",
  "WOSB",
  "HUBZone",
  "Sole Source",
];
