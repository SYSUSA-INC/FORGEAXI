/**
 * BL-NAV-LIFECYCLE (FORGE II) — the stages of the proposal lifecycle:
 * Identify · Evaluate · Decide · Capture · Plan · Develop · Deliver ·
 * Measure. Eight since BL-NAV-DECIDE (owner, 2026-12-02): Evaluate and
 * Decide cover the same stored pipeline stages, and what separates them
 * is whether the opportunity's capability matrix is complete: built,
 * with an answer on every row (owner, 2026-12-02). The compliance matrix
 * joins that rule when it exists (BL-COMPLIANCE-OPP). Each is a page under /pipeline with the chevron on top; the
 * chevron on an opportunity or proposal shows where it is. Pure;
 * unit-tested.
 */
import type { OpportunityStage } from "@/db/schema";

export type LifecycleKey = "identify" | "evaluate" | "decide" | "capture" | "plan" | "develop" | "deliver" | "measure";

export type LifecycleStage = {
  key: LifecycleKey;
  label: string;
  href: string;
  /** What the stage is for, in the owner's words. */
  description: string;
  /** The pipeline stages whose opportunities this page lists (none for Identify: it finds and creates). */
  lists: OpportunityStage[];
  /** BL-NAV-DECIDE — set where two stages list the same pipeline stages: this one holds the opportunities with, or without, a complete capability matrix. */
  matrix?: "with" | "without";
};

export const LIFECYCLE: readonly LifecycleStage[] = [
  {
    key: "identify",
    label: "Identify",
    href: "/pipeline/identify",
    description: "Find and bring in opportunities: the scout and every portal on one page, and Create for the ones you add by hand. What you add lands in the pipeline.",
    lists: [],
  },
  {
    key: "evaluate",
    label: "Evaluate",
    href: "/pipeline/evaluate",
    description: "What was identified: analyze it, build the capability matrix and the compliance matrix (one Build fills both) and answer every row of each. Once both are complete, the opportunity moves on to Decide.",
    lists: ["identified", "sources_sought"],
    matrix: "without",
  },
  {
    key: "decide",
    label: "Decide",
    href: "/pipeline/decide",
    description: "The opportunities whose capability and compliance matrices are complete, waiting for the call: Go, No-Go with a reason, or Partner. A call made before the earlier steps are complete needs a written justification.",
    lists: ["identified", "sources_sought"],
    matrix: "with",
  },
  {
    key: "capture",
    label: "Capture",
    href: "/pipeline/capture",
    description: "The Go and Partner decisions: shape the pursuit, find and qualify the partner where one is needed, then move it to Plan.",
    lists: ["qualification"],
  },
  {
    key: "plan",
    label: "Plan",
    href: "/pipeline/plan",
    description: "The response plan: the RACI, the team and charter, the Pink, Red, Gold and White Gloves teams, who writes what, the milestones.",
    lists: ["capture"],
  },
  {
    key: "develop",
    label: "Develop",
    href: "/pipeline/develop",
    description: "The response itself: the first draft, the sections, the colour-team reviews, until everyone has signed off.",
    lists: ["pre_proposal", "writing"],
  },
  {
    key: "deliver",
    label: "Deliver",
    href: "/pipeline/deliver",
    description: "Submission: the final PDF, sent from the portal so the record stays in one place.",
    lists: ["submitted"],
  },
  {
    key: "measure",
    label: "Measure",
    href: "/pipeline/measure",
    description: "How it ended: wins, losses, debriefs, and what the next bid learns from them.",
    lists: ["won", "lost", "no_bid"],
  },
] as const;

export function lifecycleStage(key: string): LifecycleStage | null {
  return LIFECYCLE.find((s) => s.key === key) ?? null;
}

export function lifecycleIndex(key: LifecycleKey): number {
  return LIFECYCLE.findIndex((s) => s.key === key);
}

/**
 * BL-STAB-14b item 3 (owner, 2026-12-10) — where a link about a stored
 * stage goes: its lifecycle stage page, so the Dashboard and the
 * opportunity page lead to the Pipeline instead of the older
 * Opportunities list. Identified and Evaluated go to the Pipeline page,
 * which shows Evaluate and Decide together (a stored stage alone does not
 * say which of the two an opportunity is under). Expired keeps the full
 * list's Expired view: after 7 days an expired one leaves the Pipeline.
 */
export function pipelineHrefForStage(stage: string): string {
  if (stage === "expired") return "/opportunities?stage=expired";
  if (stage === "identified" || stage === "sources_sought") return "/pipeline";
  return LIFECYCLE.find((s) => (s.lists as readonly string[]).includes(stage))?.href ?? "/pipeline";
}

/**
 * Where an opportunity's pipeline stage sits on the lifecycle (the stored
 * keys predate the chevron). `matrixComplete` tells Evaluate from Decide.
 */
export function lifecycleForOpportunity(stage: string, matrixComplete = false): LifecycleKey {
  for (const s of LIFECYCLE) {
    if (!(s.lists as readonly string[]).includes(stage)) continue;
    if (s.matrix && (s.matrix === "with") !== matrixComplete) continue;
    return s.key;
  }
  return "identify";
}

/** Where a proposal's colour-team stage sits: drafting and reviews are Develop, the last review and submission Deliver, the outcome Measure. */
export function lifecycleForProposal(stage: string): LifecycleKey {
  switch (stage) {
    case "white_gloves":
    case "submitted":
      return "deliver";
    case "awarded":
    case "lost":
    case "no_bid":
    case "archived":
      return "measure";
    default:
      return "develop";
  }
}
