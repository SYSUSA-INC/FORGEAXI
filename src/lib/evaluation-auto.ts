import { threeAnswerOf, type CapabilityAnswer, type CapabilityQuestion } from "@/lib/capability-matrix-types";
import { agencyMatches } from "@/lib/customer-patterns";
import { formatDollars, parseDollars } from "@/lib/money";

/**
 * BL-EVAL-AUTO (owner, 2026-12-02; mapping answered 2026-12-11, "Four from
 * matrix", Open owner decisions 21) — the Qualification scorecard filled
 * from the capability matrix and what the company already holds. Pure: no
 * DB, no AI, no cost.
 *
 * - Strategic fit: the share of answered capabilities answered Yes.
 * - Competitive posture: the share proven by past performance (Yes, proven).
 * - Resource availability: higher when fewer rows need a partner
 *   (No, a partner could cover it).
 * - Customer relationship: past performance with the same agency.
 * - Financial attractiveness: the opportunity's value against the size of
 *   contracts the company usually wins (the median of its won awards and
 *   past-performance values).
 *
 * Each share is over answered rows that are not Not applicable. A score is
 * null when there is nothing to read it from; the screen then keeps the
 * saved (or default) value and says why.
 */

export type EvaluationScoreKey =
  | "strategicFit"
  | "customerRelationship"
  | "competitivePosture"
  | "resourceAvailability"
  | "financialAttractiveness";

export const EVALUATION_SCORE_KEYS: readonly EvaluationScoreKey[] = [
  "strategicFit",
  "customerRelationship",
  "competitivePosture",
  "resourceAvailability",
  "financialAttractiveness",
];

export type AutoScore = { value: number | null; basis: string };
export type AutoScores = Record<EvaluationScoreKey, AutoScore>;

/** A score the person set by hand, and why (convention 16). */
export type ManualScore = { value: number; auto: number | null; reason: string; at: string; byUserId: string };
export type ManualScores = Partial<Record<EvaluationScoreKey, ManualScore>>;

export const MANUAL_REASON_MIN = 5;
export const MANUAL_REASON_MAX = 500;

/** Customer relationship by how many past-performance records name the same agency: 0, 1, 2, 3 or more. */
const RELATIONSHIP_BY_COUNT = [0, 50, 75, 100] as const;

export function relationshipScore(count: number): number {
  return RELATIONSHIP_BY_COUNT[Math.min(Math.max(0, Math.floor(count)), RELATIONSHIP_BY_COUNT.length - 1)];
}

/**
 * The opportunity's value against the usual contract: 100 within half to
 * twice the usual size, then 40 points off for each further doubling (or
 * halving): four times is 60, eight times 20, sixteen times 0.
 */
export function sizeScore(value: number, usual: number): number | null {
  if (!(value > 0) || !(usual > 0)) return null;
  const d = Math.abs(Math.log2(value / usual));
  if (d <= 1) return 100;
  return Math.max(0, Math.round(100 - (d - 1) * 40));
}

/** The middle of a list of positive amounts; null when there are none. */
export function medianAmount(values: readonly number[]): number | null {
  const v = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}

/** The opportunity's value: the middle of its range, or whichever end is given. */
export function opportunityValue(valueLow: string, valueHigh: string): number | null {
  const lo = parseDollars(valueLow);
  const hi = parseDollars(valueHigh);
  if (lo > 0 && hi > 0) return Math.round((lo + hi) / 2);
  return hi > 0 ? hi : lo > 0 ? lo : null;
}

function pct(n: number, d: number): number {
  return Math.round((100 * n) / d);
}

export function computeAutoScores(input: {
  questions: readonly Pick<CapabilityQuestion, "id">[];
  answers: Readonly<Record<string, Pick<CapabilityAnswer, "value">>>;
  agency: string;
  valueLow: string;
  valueHigh: string;
  /** The company's past performance: its customer and value. */
  pastPerformance: readonly { customer: string; value: string }[];
  /** Award values of pursuits the company won. */
  wonAwardValues: readonly string[];
}): AutoScores {
  let applicable = 0;
  let yes = 0;
  let proven = 0;
  let partner = 0;
  for (const q of input.questions) {
    const a = input.answers[q.id];
    if (!a) continue;
    const t = threeAnswerOf(a.value);
    if (t.answer === "na") continue;
    applicable += 1;
    if (t.answer === "yes") yes += 1;
    if (t.proven) proven += 1;
    if (a.value === "gap_partner") partner += 1;
  }
  const noMatrix = "No capability answered yet";
  const of = (n: number, what: string) => `${n} of ${applicable} answered capabilities ${what}`;

  const agency = input.agency.trim();
  const sameAgency = agency ? input.pastPerformance.filter((p) => agencyMatches(p.customer, agency)).length : 0;

  const value = opportunityValue(input.valueLow, input.valueHigh);
  const usual = medianAmount([...input.pastPerformance.map((p) => parseDollars(p.value)), ...input.wonAwardValues.map(parseDollars)]);
  const size = value != null && usual != null ? sizeScore(value, usual) : null;

  return {
    strategicFit: applicable ? { value: pct(yes, applicable), basis: of(yes, "answered Yes") } : { value: null, basis: noMatrix },
    competitivePosture: applicable ? { value: pct(proven, applicable), basis: of(proven, "proven by past performance") } : { value: null, basis: noMatrix },
    resourceAvailability: applicable
      ? { value: 100 - pct(partner, applicable), basis: of(partner, "need a partner") }
      : { value: null, basis: noMatrix },
    customerRelationship: agency
      ? {
          value: relationshipScore(sameAgency),
          basis: `${sameAgency} past-performance record${sameAgency === 1 ? "" : "s"} with ${agency}`,
        }
      : { value: null, basis: "The opportunity names no agency" },
    financialAttractiveness:
      size != null
        ? { value: size, basis: `Value ${formatDollars(value!)} against a usual contract of ${formatDollars(usual!)}` }
        : { value: null, basis: value == null ? "The opportunity has no value" : "No won contract or past-performance value to compare with" },
  };
}

/**
 * The scores a save needs a reason for: those that differ from their
 * calculated value. A score with no calculated value is the person's own
 * and needs none, as before. A score already set by hand at the same value
 * keeps its earlier reason and needs no new one.
 */
export function changedFromAuto(
  scores: Readonly<Record<EvaluationScoreKey, number>>,
  auto: AutoScores,
  manual: ManualScores,
): EvaluationScoreKey[] {
  return EVALUATION_SCORE_KEYS.filter((k) => {
    const a = auto[k].value;
    if (a == null || scores[k] === a) return false;
    return manual[k]?.value !== scores[k];
  });
}

/**
 * The values in effect: a hand-set score stays; any other score follows
 * its calculated value; with neither, the saved value.
 */
export function effectiveScores(
  saved: Readonly<Record<EvaluationScoreKey, number>>,
  auto: AutoScores,
  manual: ManualScores,
): Record<EvaluationScoreKey, number> {
  const out = { ...saved };
  for (const k of EVALUATION_SCORE_KEYS) {
    const m = manual[k];
    const a = auto[k].value;
    out[k] = m ? m.value : a ?? saved[k];
  }
  return out;
}
