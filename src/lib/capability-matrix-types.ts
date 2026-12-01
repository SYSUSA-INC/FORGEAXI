import { z } from "zod";
import type { SolicitationRequirement } from "@/db/schema";

/**
 * BL-CAP-MATRIX — the capability matrix as a questionnaire. Pure types and
 * logic (no DB, no AI): the question set, the answer scale, the standing
 * questions every opportunity gets, and the carry-over of answers when the
 * questions are rebuilt from a re-parsed solicitation.
 */

export type CapabilityQuestionKind = "shall" | "should" | "may" | "standing";

export type CapabilityQuestion = {
  /** "s1".."s9" for standing questions, "q1".. for drafted ones. */
  id: string;
  text: string;
  /** Requirement references the question covers (e.g. "C.3.2"); empty for standing. */
  refs: string[];
  kind: CapabilityQuestionKind;
  /** Short grouping label ("Security", "Staffing", "Past performance"). */
  area: string;
};

export const CAPABILITY_ANSWER_VALUES = [
  "have_proven",
  "have_unproven",
  "partial",
  "gap_partner",
  "gap_none",
  "na",
] as const;
export type CapabilityAnswerValue = (typeof CAPABILITY_ANSWER_VALUES)[number];

export const CAPABILITY_ANSWER_LABELS: Record<CapabilityAnswerValue, string> = {
  have_proven: "Have it, proven",
  have_unproven: "Have it, unproven",
  partial: "Partial",
  gap_partner: "Gap: partner needed",
  gap_none: "Gap: no plan",
  na: "Not applicable",
};

export type CapabilityAnswer = {
  value: CapabilityAnswerValue;
  /** A past-performance or knowledge-base citation, or a note. */
  evidence: string;
  /** A company (teaming partner or subcontractor) that would cover a gap. */
  partnerCompanyId: string | null;
  /** BL-NAV-LIFECYCLE 2b — how much a Partial answer covers, 5..95; absent on older answers (counted as 50). */
  percent?: number | null;
  updatedAt: string;
  updatedByUserId: string;
};

/**
 * BL-NAV-LIFECYCLE 2b (FORGE II footnote 5, E-5 to E-8) — the answers as
 * people give them: Yes, Partial with a percentage, No (or Not
 * applicable), over the six stored values, which PWin and coverage keep
 * reading. Yes carries "proven by past performance" (have_proven, else
 * have_unproven); No carries "a partner could cover it" (gap_partner,
 * else gap_none). Pure.
 */
export type ThreeAnswer = "yes" | "partial" | "no" | "na";

export const THREE_ANSWER_LABELS: Record<ThreeAnswer, string> = { yes: "Yes", partial: "Partial", no: "No", na: "Not applicable" };

export const PARTIAL_PERCENT = { min: 5, max: 95, step: 5, default: 50 } as const;

/** A Partial's percentage, rounded to the step and kept within 5..95. */
export function clampPartialPercent(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return PARTIAL_PERCENT.default;
  const stepped = Math.round(v / PARTIAL_PERCENT.step) * PARTIAL_PERCENT.step;
  return Math.min(PARTIAL_PERCENT.max, Math.max(PARTIAL_PERCENT.min, stepped));
}

export function threeAnswerOf(value: CapabilityAnswerValue): { answer: ThreeAnswer; proven: boolean; partnerCould: boolean } {
  switch (value) {
    case "have_proven":
      return { answer: "yes", proven: true, partnerCould: false };
    case "have_unproven":
      return { answer: "yes", proven: false, partnerCould: false };
    case "partial":
      return { answer: "partial", proven: false, partnerCould: false };
    case "gap_partner":
      return { answer: "no", proven: false, partnerCould: true };
    case "gap_none":
      return { answer: "no", proven: false, partnerCould: false };
    default:
      return { answer: "na", proven: false, partnerCould: false };
  }
}

export function storedValueOf(input: { answer: ThreeAnswer; proven?: boolean; partnerCould?: boolean }): CapabilityAnswerValue {
  if (input.answer === "yes") return input.proven ? "have_proven" : "have_unproven";
  if (input.answer === "partial") return "partial";
  if (input.answer === "no") return input.partnerCould ? "gap_partner" : "gap_none";
  return "na";
}

/** How an answer reads ("Yes, proven", "Partial, 60%", "No, a partner could cover it"). */
export function answerLabel(a: { value: CapabilityAnswerValue; percent?: number | null }): string {
  switch (a.value) {
    case "have_proven":
      return "Yes, proven";
    case "have_unproven":
      return "Yes";
    case "partial":
      return `Partial, ${clampPartialPercent(a.percent ?? PARTIAL_PERCENT.default)}%`;
    case "gap_partner":
      return "No, a partner could cover it";
    case "gap_none":
      return "No";
    default:
      return "Not applicable";
  }
}

/** Where a suggested answer came from (phase C). */
export type CapabilitySuggestionSource =
  | { kind: "matrix"; ref: string; label: string }
  | { kind: "knowledge"; ref: string; label: string }
  | { kind: "past_performance"; ref: string; label: string }
  | { kind: "prior"; ref: string; label: string }
  | { kind: "model"; ref: string; label: string };

/**
 * An answer FORGE proposes. It never counts: coverage and PWin read
 * `answers` only. A person confirms it (it becomes an answer) or
 * changes it (their own answer replaces it) or dismisses it.
 */
export type CapabilitySuggestion = {
  value: CapabilityAnswerValue;
  evidence: string;
  /** One sentence on why, for the person deciding. */
  reason: string;
  sources: CapabilitySuggestionSource[];
  suggestedAt: string;
};

export const CAPABILITY_EVIDENCE_MAX = 1_000;
export const CAPABILITY_QUESTION_TEXT_MAX = 400;
export const CAPABILITY_DRAFTED_MAX = 20;
export const CAPABILITY_DRAFTED_MIN = 10;

/**
 * On every opportunity's matrix, before the extracted rows. BL-STAB-13b:
 * worded as required capabilities, not questions (a matrix built before
 * keeps its wording until it is rebuilt; answers carry over by id).
 */
export const STANDING_QUESTIONS: ReadonlyArray<Omit<CapabilityQuestion, "refs" | "kind">> = [
  { id: "s1", area: "Position", text: "Incumbent on the current contract, or a subcontractor on it" },
  { id: "s2", area: "Security", text: "The facility and personnel clearances the work needs" },
  { id: "s3", area: "Staffing", text: "The key personnel the solicitation asks for, named, with the required experience" },
  { id: "s4", area: "Past performance", text: "Relevant past performance from the last 3 to 5 years, at a similar size and scope" },
  { id: "s5", area: "Certifications", text: "The certifications named or implied (CMMC, ISO, FedRAMP, or others)" },
  { id: "s6", area: "Facilities", text: "The facility, equipment and systems the work needs" },
  { id: "s7", area: "Financial", text: "The funds to start up and carry the cash flow for a contract of this size" },
  { id: "s8", area: "Geography", text: "Performance at the place of performance, with the on-site presence required" },
  { id: "s9", area: "Eligibility", text: "Eligibility for the set-aside, under a NAICS code the company performs under" },
];

/** What the model returns: drafted questions only (standing ones are added here). */
/** How many requirement references one line keeps. */
export const CAPABILITY_REFS_MAX = 12;
const CAPABILITY_AREA_MAX = 40;

/**
 * BL-STAB-13 — what is accepted from the model is deliberately wider than
 * what is kept. One line citing 13 requirements, a 41-character area or
 * a 21st line used to fail the whole answer ("AI returned an unexpected
 * format"), which a long solicitation produced every time (owner,
 * 2026-12-01). `buildQuestionSet` trims each line to the limits instead.
 */
export const draftedQuestionSchema = z.object({
  questions: z
    .array(
      z.object({
        text: z.string().max(4_000),
        refs: z.array(z.string().max(200)).max(300),
        kind: z.enum(["shall", "should", "may"]),
        area: z.string().max(200),
      }),
    )
    .min(1)
    .max(300),
});
export type DraftedQuestions = z.infer<typeof draftedQuestionSchema>;

/**
 * The full question set: standing questions first, then the drafted ones
 * with ids q1.., de-duplicated by text, capped, and with refs trimmed to
 * ones the requirement list actually has (the model may invent a ref).
 */
export function buildQuestionSet(
  drafted: DraftedQuestions["questions"],
  knownRefs: ReadonlySet<string>,
): CapabilityQuestion[] {
  const standing: CapabilityQuestion[] = STANDING_QUESTIONS.map((q) => ({ ...q, refs: [], kind: "standing" }));
  const seen = new Set<string>(standing.map((q) => normalise(q.text)));
  const out: CapabilityQuestion[] = [];
  for (const q of drafted) {
    const text = q.text.replace(/\s+/g, " ").trim().slice(0, CAPABILITY_QUESTION_TEXT_MAX);
    const key = normalise(text);
    // Too short to be a capability ("Yes?"), or said already.
    if (text.length < 8 || !key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `q${out.length + 1}`,
      text,
      refs: [...new Set(q.refs.map((r) => r.trim()).filter((r) => r && knownRefs.has(r)))].slice(0, CAPABILITY_REFS_MAX),
      kind: q.kind,
      area: q.area.replace(/\s+/g, " ").trim().slice(0, CAPABILITY_AREA_MAX).trim() || "General",
    });
    if (out.length >= CAPABILITY_DRAFTED_MAX) break;
  }
  return [...standing, ...out];
}

/**
 * After a rebuild, keep an answer when its question still exists with the
 * same text (standing questions always carry over; drafted ones carry over
 * by text, not id, since ids are re-numbered).
 */
export function carryOverAnswers(
  previousQuestions: CapabilityQuestion[],
  previousAnswers: Record<string, CapabilityAnswer>,
  nextQuestions: CapabilityQuestion[],
): Record<string, CapabilityAnswer> {
  const byText = new Map<string, CapabilityAnswer>();
  for (const q of previousQuestions) {
    const a = previousAnswers[q.id];
    if (a) byText.set(q.kind === "standing" ? q.id : normalise(q.text), a);
  }
  const out: Record<string, CapabilityAnswer> = {};
  for (const q of nextQuestions) {
    const a = byText.get(q.kind === "standing" ? q.id : normalise(q.text));
    if (a) out[q.id] = a;
  }
  return out;
}

/** Names the requirement set the questions came from. */
export function parseVersionOf(input: {
  primarySolicitationId: string | null;
  requirements: SolicitationRequirement[];
}): string {
  const refs = input.requirements.map((r) => r.ref).sort().join("|");
  let h = 0;
  for (let i = 0; i < refs.length; i++) h = (h * 31 + refs.charCodeAt(i)) | 0;
  return `${input.primarySolicitationId ?? "none"}:${input.requirements.length}:${(h >>> 0).toString(16)}`;
}

export function answeredCount(questions: CapabilityQuestion[], answers: Record<string, CapabilityAnswer>): number {
  return questions.filter((q) => answers[q.id]).length;
}

function normalise(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** How many questions are answered Yes, Partial, No and Not applicable (questions no longer in the set are left out). */
export function threeAnswerCounts(questions: Pick<CapabilityQuestion, "id">[], answers: Record<string, Pick<CapabilityAnswer, "value">>): Record<ThreeAnswer, number> {
  const out: Record<ThreeAnswer, number> = { yes: 0, partial: 0, no: 0, na: 0 };
  for (const q of questions) {
    const a = answers[q.id];
    if (a) out[threeAnswerOf(a.value).answer] += 1;
  }
  return out;
}
