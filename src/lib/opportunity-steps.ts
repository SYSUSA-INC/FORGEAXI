/**
 * BL-NAV-OPP-STEPS (owner, 2026-12-02) — the steps row on an opportunity:
 * which steps show at the stage the opportunity has reached, and how far
 * along each one is. One rule per step, stated in the user manual (§5.4).
 * Green is complete, brass partly done, muted not started; red is kept
 * for blocked or overdue (docs/DESIGN_SYSTEM.md §4). Pure; unit-tested.
 */
import { lifecycleForOpportunity, lifecycleIndex, type LifecycleKey } from "@/lib/lifecycle";
import { DECISION_LABELS, matrixComplete, type EvaluateDecisionKind } from "@/lib/opportunity-decision";

/** `reference` is a page with nothing to complete (or nothing required of it): it carries no colour. */
export type StepStatus = "complete" | "partial" | "not_started" | "blocked" | "reference";

export type StepKey = "overview" | "analysis" | "capability" | "compliance" | "questionnaire" | "partners" | "scorecard" | "decision" | "competitors" | "similar" | "plan" | "develop" | "deliver";

export type StepGroupKey = Extract<LifecycleKey, "evaluate" | "decide" | "capture" | "plan" | "develop" | "deliver">;

export type OpportunityStep = {
  key: StepKey;
  label: string;
  /** The page under /opportunities/<id>: "" is the Overview. */
  path: string;
  /** A place on that page (the Decision sits under the scorecard). */
  hash?: string;
  group: StepGroupKey;
  status: StepStatus;
  /** Why it has that status, in plain words. */
  note: string;
};

export type StepSignals = {
  /** The stored pipeline stage. */
  stage: string;
  /** True when the response date has passed and the pursuit is still open. */
  overdue: boolean;
  overview: { agency: boolean; dueDate: boolean; owner: boolean };
  analysed: boolean;
  /** The capability matrix: its rows and how many have an answer. */
  questions: number;
  answered: number;
  /** BL-COMPLIANCE-OPP — the opportunity's compliance matrix: its rows and how many have an answer (zero rows until it is built). Null leaves the step out. */
  compliance: { rows: number; answered: number } | null;
  partners: { listed: number; chosen: number };
  decision: EvaluateDecisionKind | null;
  scorecardSaved: boolean;
  competitors: number;
  /** Anything on the plan: a person named, a milestone, or a charter begun. */
  planStarted: boolean;
  hasProposal: boolean;
};

export const STEP_GROUP_LABELS: Record<StepGroupKey, string> = { evaluate: "Evaluate", decide: "Decide", capture: "Capture", plan: "Plan", develop: "Develop", deliver: "Deliver" };

export const STEP_STATUS_LABELS: Record<StepStatus, string> = { complete: "Complete", partial: "Partly done", not_started: "Not started", blocked: "Blocked or overdue", reference: "Reference" };

const GROUPS: readonly StepGroupKey[] = ["evaluate", "decide", "capture", "plan", "develop", "deliver"];

/** The stages that come after each step's own work is over. */
const PAST_PLAN = ["pre_proposal", "writing", "submitted", "won", "lost"];
const PAST_DEVELOP = ["submitted", "won", "lost"];

/**
 * The last group of steps the opportunity has reached. A closed pursuit
 * shows its whole path when it was submitted (won, lost); a no-bid shows
 * up to the decision, where it closed.
 */
export function reachedGroup(stage: string, complete: boolean): StepGroupKey {
  if (stage === "won" || stage === "lost") return "deliver";
  if (stage === "no_bid") return "decide";
  const at = lifecycleForOpportunity(stage, complete);
  return (GROUPS as readonly string[]).includes(at) ? (at as StepGroupKey) : "evaluate";
}

type Verdict = { status: StepStatus; note: string };

function matrixVerdict(rows: number, answered: number, name: string): Verdict {
  if (rows === 0) return { status: "not_started", note: `The ${name} has not been built` };
  if (answered < rows) return { status: "partial", note: `${answered} of ${rows} answered` };
  return { status: "complete", note: `All ${rows} rows answered` };
}

function verdicts(s: StepSignals): Record<StepKey, Verdict> {
  const missing = [s.overview.agency ? "" : "agency", s.overview.dueDate ? "" : "response date", s.overview.owner ? "" : "owner"].filter(Boolean);
  const partners: Verdict =
    s.partners.chosen > 0
      ? { status: "complete", note: `${s.partners.chosen} chosen` }
      : s.partners.listed > 0
        ? { status: "partial", note: `${s.partners.listed} listed, none chosen` }
        : s.decision === "partner"
          ? { status: "blocked", note: "Decided PARTNER: choose a partner before the plan" }
          : s.decision === "go"
            ? { status: "reference", note: "Decided GO: no partner is required" }
            : { status: "not_started", note: "No partner listed" };
  return {
    overview: missing.length === 0 ? { status: "complete", note: "Agency, response date and owner are set" } : { status: "partial", note: `Not set: ${missing.join(", ")}` },
    analysis: s.analysed ? { status: "complete", note: "The analysis has run" } : { status: "not_started", note: "The analysis has not been run" },
    capability: matrixVerdict(s.questions, s.answered, "capability matrix"),
    compliance: matrixVerdict(s.compliance?.rows ?? 0, s.compliance?.answered ?? 0, "compliance matrix"),
    questionnaire: { status: "reference", note: "Questions to send to the agency, and the answers it released: optional, nothing to complete" },
    partners,
    scorecard: s.scorecardSaved ? { status: "complete", note: "The scorecard is saved" } : { status: "not_started", note: "The scorecard has not been saved" },
    decision: s.decision ? { status: "complete", note: `Decided ${DECISION_LABELS[s.decision]}` } : { status: "not_started", note: "No decision recorded" },
    competitors: s.competitors > 0 ? { status: "complete", note: `${s.competitors} recorded` } : { status: "not_started", note: "No competitor recorded" },
    similar: { status: "reference", note: "Past awards like this one: a reference, nothing to complete" },
    plan: PAST_PLAN.includes(s.stage) ? { status: "complete", note: "The plan moved on to Develop" } : s.planStarted ? { status: "partial", note: "The plan is started; not yet moved to Develop" } : { status: "not_started", note: "Nothing on the plan yet" },
    develop: PAST_DEVELOP.includes(s.stage) ? { status: "complete", note: "The response was submitted" } : s.hasProposal ? { status: "partial", note: "The draft exists; not yet submitted" } : { status: "not_started", note: "No draft yet" },
    deliver: PAST_DEVELOP.includes(s.stage) ? { status: "complete", note: "Submitted" } : { status: "not_started", note: "Not submitted" },
  };
}

const ORDER: readonly { key: StepKey; label: string; path: string; hash?: string; group: StepGroupKey }[] = [
  { key: "overview", label: "Overview", path: "", group: "evaluate" },
  { key: "analysis", label: "Analysis", path: "analysis", group: "evaluate" },
  { key: "capability", label: "Capability matrix", path: "capability", group: "evaluate" },
  // BL-COMPLIANCE-OPP a2 — beside Capability. It does not gate Decide yet (PR b).
  { key: "compliance", label: "Compliance matrix", path: "compliance", group: "evaluate" },
  { key: "questionnaire", label: "Questionnaire", path: "questionnaire", group: "evaluate" },
  { key: "partners", label: "Partners", path: "partners", group: "evaluate" },
  { key: "scorecard", label: "Scorecard", path: "evaluation", group: "decide" },
  { key: "decision", label: "Decision", path: "evaluation", hash: "decision", group: "decide" },
  { key: "competitors", label: "Competitors", path: "competitors", group: "capture" },
  { key: "similar", label: "Similar awards", path: "similar", group: "capture" },
  { key: "plan", label: "Plan", path: "plan", group: "plan" },
  { key: "develop", label: "Develop", path: "develop", group: "develop" },
  { key: "deliver", label: "Deliver", path: "deliver", group: "deliver" },
];

/**
 * Every step with its status, split into the ones the opportunity has
 * reached (`shown`) and the ones of later stages (`later`). A later
 * step's page still opens by its address; the row shows it only while
 * that page is open.
 */
export function opportunitySteps(s: StepSignals): { reached: StepGroupKey; shown: OpportunityStep[]; later: OpportunityStep[]; decideEarly: boolean } {
  const reached = reachedGroup(s.stage, matrixComplete({ questions: s.questions, answered: s.answered }));
  const upTo = lifecycleIndex(reached);
  const v = verdicts(s);
  const shown: OpportunityStep[] = [];
  const later: OpportunityStep[] = [];
  for (const def of ORDER) {
    if (def.key === "compliance" && !s.compliance) continue;
    let { status, note } = v[def.key];
    if (s.overdue && (status === "partial" || status === "not_started")) {
      status = "blocked";
      note = `Overdue, the response date has passed: ${note.charAt(0).toLowerCase()}${note.slice(1)}`;
    }
    (lifecycleIndex(def.group) <= upTo ? shown : later).push({ ...def, status, note });
  }
  // Open owner decision 23 (owner, 2026-12-11: "Add 'Decide early'") — while
  // the opportunity is still in Evaluate with no decision, the row offers the
  // Decision page; deciding there before the steps are done asks for a
  // written reason, audited (BL-NAV-DECIDE).
  const decideEarly = reached === "evaluate" && !s.decision && !["won", "lost", "no_bid"].includes(s.stage);
  return { reached, shown, later, decideEarly };
}

/**
 * The dot on each lifecycle chevron (owner, 2026-12-02): one status per
 * stage reached, summing up its steps. Red if any step is blocked or
 * overdue; green when every step is complete; grey when none is begun;
 * otherwise brass. Reference steps do not count. A stage with no steps
 * (Identify, Measure) or not reached yet has no dot.
 */
export function stageRollup(shown: readonly OpportunityStep[]): Partial<Record<StepGroupKey, Exclude<StepStatus, "reference">>> {
  const out: Partial<Record<StepGroupKey, Exclude<StepStatus, "reference">>> = {};
  for (const g of GROUPS) {
    const st = shown.filter((s) => s.group === g && s.status !== "reference").map((s) => s.status);
    if (st.length === 0) continue;
    out[g] = st.includes("blocked") ? "blocked" : st.every((x) => x === "complete") ? "complete" : st.every((x) => x === "not_started") ? "not_started" : "partial";
  }
  return out;
}

/** Dot classes per status, shared by the steps row and the lifecycle chevron. */
export const STEP_DOT: Record<StepStatus, string> = { complete: "bg-green", partial: "bg-brass", not_started: "border border-muted", blocked: "bg-red", reference: "hidden" };

/** The Evaluate row's button while the capability matrix has rows without an answer. */
export function answerMatrixLabel(r: { questions: number; answered: number }): string {
  return `Answer capability matrix · ${r.answered} of ${r.questions}`;
}
