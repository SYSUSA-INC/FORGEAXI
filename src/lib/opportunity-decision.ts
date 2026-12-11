/**
 * BL-NAV-LIFECYCLE phase 2a — the Evaluate decision's rules (FORGE II
 * footnote 5; owner's choices 2026-11-06): GO and PARTNER move the
 * opportunity to Capture (stage Qualified; GO goes on to Plan without the
 * partner tasks); NO-GO closes it (No bid) and needs a category and a
 * reason in the team's own words, so FORGE can learn from it. Pure.
 */
import type { OpportunityDecisionKind, OpportunityStage } from "@/db/schema";

/** The three calls the team makes at Evaluate; `plan` is what a plan's Move to Develop writes (4c-2), never chosen here. */
export type EvaluateDecisionKind = Exclude<OpportunityDecisionKind, "plan">;

export const DECISION_LABELS: Record<OpportunityDecisionKind, string> = { go: "GO", no_go: "NO-GO", partner: "PARTNER", plan: "PLAN" };

/** Where each decision takes the opportunity. */
export const DECISION_STAGE: Record<EvaluateDecisionKind, OpportunityStage> = { go: "qualification", no_go: "no_bid", partner: "qualification" };

export const NO_GO_CATEGORIES = [
  { key: "scope", label: "Scope isn't ours" },
  { key: "capacity", label: "No capacity or staff" },
  { key: "price", label: "Can't win on price" },
  { key: "competition", label: "Competition or incumbent too strong" },
  { key: "timing", label: "Not enough time" },
  { key: "relationship", label: "No customer relationship" },
  { key: "compliance", label: "Can't meet a requirement or set-aside" },
  { key: "other", label: "Other" },
] as const;
export type NoGoCategory = (typeof NO_GO_CATEGORIES)[number]["key"];

/** A No-Go's reason: at least this many characters of the team's own words. */
export const NO_GO_REASON_MIN = 20;

export type DecisionInput = { decision: string; category?: string; reason?: string; bypassReason?: string };

/** BL-NAV-DECIDE — a decision made with a step missing needs a justification of at least this many characters. */
export const BYPASS_REASON_MIN = 20;

/**
 * BL-NAV-DECIDE (owner, 2026-12-02) — the steps before a decision that
 * are not complete, in plain words; empty when all are. The steps today:
 * the analysis has run, the capability matrix is built and every one of
 * its rows has an answer, and (BL-COMPLIANCE-OPP b) the compliance
 * matrix is built and every one of its items has an answer. Pure.
 */
export function decisionGaps(r: { analysed: boolean; questions: number; answered: number; compliance: ComplianceCounts | null }): string[] {
  const gaps: string[] = [];
  if (!r.analysed) gaps.push("The analysis has not been run");
  if (r.questions === 0) gaps.push("The capability matrix has not been built");
  else if (r.answered < r.questions) {
    const n = r.questions - r.answered;
    gaps.push(`${n} of ${r.questions} required ${n === 1 ? "capability has" : "capabilities have"} no answer in the capability matrix`);
  }
  const c = r.compliance;
  if (!c || c.rows === 0) gaps.push("The compliance matrix has not been built");
  else if (c.answered < c.rows) {
    const n = c.rows - c.answered;
    gaps.push(`${n} of ${c.rows} compliance ${n === 1 ? "item has" : "items have"} no answer`);
  }
  return gaps;
}

/** The justification as it will be stored, or why it cannot be. Pure. */
export function checkBypass(gaps: string[], raw: string | undefined): { ok: true; bypassReason: string } | { ok: false; error: string } {
  if (gaps.length === 0) return { ok: true, bypassReason: "" };
  const bypassReason = (raw ?? "").trim().slice(0, 4000);
  if (bypassReason.length < BYPASS_REASON_MIN) return { ok: false, error: `Steps before the decision are not complete (${gaps.join("; ")}). Say why you are deciding without them (at least ${BYPASS_REASON_MIN} characters).` };
  return { ok: true, bypassReason };
}

/** The decision as it will be stored, or why it can't be. */
export function checkDecision(input: DecisionInput): { ok: true; decision: EvaluateDecisionKind; category: string; reason: string } | { ok: false; error: string } {
  const decision = input.decision as EvaluateDecisionKind;
  if (!Object.prototype.hasOwnProperty.call(DECISION_STAGE, decision)) return { ok: false, error: "Choose GO, NO-GO or PARTNER." };
  const reason = (input.reason ?? "").trim().slice(0, 4000);
  if (decision !== "no_go") return { ok: true, decision, category: "", reason };
  const category = NO_GO_CATEGORIES.find((c) => c.key === input.category)?.key;
  if (!category) return { ok: false, error: "Choose why it's a NO-GO." };
  if (reason.length < NO_GO_REASON_MIN) return { ok: false, error: `Say why in your own words (at least ${NO_GO_REASON_MIN} characters): ForgeAXI learns from it.` };
  return { ok: true, decision, category, reason };
}

/** The activity note a decision leaves on the opportunity. */
export function decisionNote(d: { decision: OpportunityDecisionKind; category: string; reason: string }): string {
  const cat = NO_GO_CATEGORIES.find((c) => c.key === d.category)?.label;
  return [`Decision: ${DECISION_LABELS[d.decision]}.`, cat ? `Reason: ${cat}.` : "", d.reason].filter(Boolean).join(" ");
}

/** The Evaluate list's filters. */
export const EVALUATE_FILTERS = [
  { key: "all", label: "All" },
  { key: "needs_analysis", label: "Needs analysis" },
  { key: "needs_matrix", label: "Needs matrix" },
  { key: "needs_compliance", label: "Needs compliance" },
  { key: "ready", label: "Ready to decide" },
] as const;
export type EvaluateFilter = (typeof EVALUATE_FILTERS)[number]["key"];

export function evaluateFilter(v: string | undefined): EvaluateFilter {
  return EVALUATE_FILTERS.some((f) => f.key === v) ? (v as EvaluateFilter) : "all";
}

/** Whether an Evaluate row belongs under a filter: analysed or not, the matrix built or not. */
/** BL-COMPLIANCE-OPP — the compliance matrix's rows and how many have a confirmed answer; null when there is none. */
export type ComplianceCounts = { rows: number; answered: number };

/** The compliance matrix is complete: built, with an answer (N/A counts) on every item. Pure. */
export function complianceComplete(c: ComplianceCounts | null | undefined): boolean {
  return !!c && c.rows > 0 && c.answered >= c.rows;
}

/**
 * BL-NAV-DECIDE — the matrices are complete, which lists the opportunity
 * under Decide: the capability matrix is built with an answer (N/A
 * counts) on every row, **and** (BL-COMPLIANCE-OPP b; owner, 2026-12-02:
 * "Both of them, when completed, move the opportunity to the Decide
 * stage") so is the compliance matrix. Pure.
 */
export function matrixComplete(r: { questions: number; answered: number; compliance: ComplianceCounts | null }): boolean {
  return r.questions > 0 && r.answered >= r.questions && complianceComplete(r.compliance);
}

/** BL-NAV-DECIDE — the filters each of the two pages offers: Evaluate holds no complete matrix, Decide nothing without one. */
export function filtersFor(page: "evaluate" | "decide"): readonly (typeof EVALUATE_FILTERS)[number][] {
  return EVALUATE_FILTERS.filter((f) => f.key === "all" || f.key === "needs_analysis" || (page === "decide" ? f.key === "ready" : f.key === "needs_matrix" || f.key === "needs_compliance"));
}

export function matchesEvaluateFilter(r: { analysed: boolean; matrixBuilt: boolean; complianceDone: boolean }, f: EvaluateFilter): boolean {
  if (f === "needs_analysis") return !r.analysed;
  if (f === "needs_matrix") return !r.matrixBuilt;
  if (f === "needs_compliance") return !r.complianceDone;
  if (f === "ready") return r.analysed && r.matrixBuilt;
  return true;
}

/**
 * BL-EVAL-ORDER (owner, 2026-12-02) — the order of the Evaluate list:
 * first the opportunities whose capability matrix is built and has rows
 * without an answer (questions waiting for the team), then the rest. In
 * each group the earliest response date comes first; an opportunity with
 * no date follows the dated ones, and an expired one (its date has
 * passed) goes last. Pure; the sort is stable.
 */
export function evaluateOrder<T extends { questions: number; answered: number; days: number | null }>(rows: readonly T[]): T[] {
  const group = (r: T) => (r.questions > 0 && r.answered < r.questions ? 0 : 1);
  const dueRank = (r: T) => (r.days === null ? 1 : r.days < 0 ? 2 : 0);
  return [...rows].sort((a, b) => group(a) - group(b) || dueRank(a) - dueRank(b) || (a.days ?? 0) - (b.days ?? 0));
}

/** Days until a due date (negative once past), or null. */
export function daysLeft(dueIso: string | null, now: Date = new Date()): number | null {
  if (!dueIso) return null;
  const t = Date.parse(dueIso);
  return Number.isNaN(t) ? null : Math.ceil((t - now.getTime()) / 86_400_000);
}
