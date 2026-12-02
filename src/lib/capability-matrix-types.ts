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
  /** BL-STAB-13h — a row a person added by hand (id "u…"); a rebuild keeps it. */
  added?: boolean;
  /**
   * BL-STAB-13i — the solicitation requirements this row covers, as they
   * were read when the matrix was built: the section each sits in and
   * its text. `refs` is the list of their sections. Absent on a matrix
   * built before, on standing rows and on rows added by hand.
   */
  sources?: CapabilitySource[];
};

export type CapabilitySource = { ref: string; kind: "shall" | "should" | "may"; text: string };
/** How many requirements one row keeps the text of, and how much of each. */
export const CAPABILITY_SOURCES_MAX = 40;
export const CAPABILITY_SOURCE_TEXT_MAX = 1500;

/** BL-STAB-13i — the number a requirement is cited by in the build prompt: R1, R2, … in the solicitation's order. */
export function requirementCiteKey(index: number): string {
  return `R${index + 1}`;
}

function sameSource(a: { ref: string; text: string }, b: { ref: string; text: string }): boolean {
  return a.ref === b.ref && a.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX) === b.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX);
}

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
/** BL-STAB-13d — the Comments column: one note per row, ours, never shown to a partner. */
export const CAPABILITY_ROW_COMMENT_MAX = 500;
/** BL-STAB-13h — rows a person may add by hand to one matrix. */
export const CAPABILITY_ADDED_MAX = 100;
/**
 * BL-STAB-13c — no ceiling of 20 rows any more: every requirement lands
 * in a row. This is only a guard against a runaway answer.
 */
export const CAPABILITY_DRAFTED_MAX = 400;
/** Requirements read per AI call; a Build makes one call per batch. */
export const CAPABILITY_BATCH_SIZE = 40;
/** The notice text is read when no solicitation is parsed, if it says this much. */
export const CAPABILITY_DESCRIPTION_MIN = 200;

/** The requirements in batches, in the solicitation's own order. Pure. */
export function capabilityBatches<T>(requirements: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < requirements.length; i += CAPABILITY_BATCH_SIZE) out.push(requirements.slice(i, i + CAPABILITY_BATCH_SIZE));
  return out;
}

/** How many AI requests a Build spends: one per batch, and one when it reads the notice text instead. */
export function capabilityBuildCost(requirementCount: number): number {
  return Math.max(1, Math.ceil(requirementCount / CAPABILITY_BATCH_SIZE));
}

/**
 * The requirements no row of the matrix cites, in the given order. Pure.
 * BL-STAB-13i — a matrix that keeps its rows' requirements is checked
 * requirement by requirement; one built before is checked by section
 * reference, as it was (several requirements under one section then
 * count as covered together, and one with no section never does).
 */
export function uncoveredRequirements<R extends { ref: string; text?: string }>(requirements: readonly R[], questions: readonly Pick<CapabilityQuestion, "refs" | "sources">[]): R[] {
  const sources = questions.flatMap((q) => q.sources ?? []);
  if (questions.some((q) => q.sources)) return requirements.filter((r) => !sources.some((s) => sameSource(s, { ref: r.ref, text: r.text ?? "" })));
  const cited = new Set(questions.flatMap((q) => q.refs));
  return requirements.filter((r) => !cited.has(r.ref));
}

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
 * The full set of rows: the standing ones first, then the extracted ones
 * with ids q1.., and with citations trimmed to requirements the list
 * actually has (the model may invent one). BL-STAB-13i: the model cites
 * a requirement by its number (R1, R2, …), because a section reference
 * is not unique (five requirements can sit under "SOW Section 3.1") and
 * can be empty; each row keeps the requirements it covers (`sources`)
 * and lists every section they sit in (`refs`). A citation written as a
 * section reference is still accepted, and stands for every requirement
 * under that section. BL-STAB-13c: rows that say
 * the same thing (two batches can) become one row citing both sets of
 * requirements, areas that differ only in case are one area, and the
 * rows of an area sit together, areas in the order they first appear.
 */
export function buildQuestionSet(
  drafted: DraftedQuestions["questions"],
  requirements: readonly SolicitationRequirement[],
): CapabilityQuestion[] {
  const byCite = new Map<string, number[]>();
  requirements.forEach((r, i) => {
    byCite.set(requirementCiteKey(i).toLowerCase(), [i]);
  });
  requirements.forEach((r, i) => {
    const ref = r.ref.trim().toLowerCase();
    // A section reference that looks like a number key ("R1") never shadows the key.
    if (!ref || /^r\d+$/.test(ref)) return;
    byCite.set(ref, [...(byCite.get(ref) ?? []), i]);
  });
  const cited = (raw: readonly string[]): number[] => [...new Set(raw.flatMap((c) => byCite.get(c.replace(/^[\s\[(]+|[\s\])]+$/g, "").toLowerCase()) ?? []))].sort((a, b) => a - b);
  const finish = (row: CapabilityQuestion, indexes: number[]) => {
    const all = [...new Set([...(rowIndexes.get(row) ?? []), ...indexes])].sort((a, b) => a - b);
    rowIndexes.set(row, all);
    row.sources = all.slice(0, CAPABILITY_SOURCES_MAX).map((i) => ({ ref: requirements[i]!.ref.trim(), kind: requirements[i]!.kind, text: requirements[i]!.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX) }));
    row.refs = [...new Set(all.map((i) => requirements[i]!.ref.trim()).filter(Boolean))].slice(0, CAPABILITY_REFS_MAX);
  };
  const rowIndexes = new Map<CapabilityQuestion, number[]>();
  const standing: CapabilityQuestion[] = STANDING_QUESTIONS.map((q) => ({ ...q, refs: [], kind: "standing" }));
  const seen = new Set<string>(standing.map((q) => normalise(q.text)));
  const rows: CapabilityQuestion[] = [];
  const byKey = new Map<string, CapabilityQuestion>();
  const areas = new Map<string, string>();
  for (const q of drafted) {
    const text = q.text.replace(/\s+/g, " ").trim().slice(0, CAPABILITY_QUESTION_TEXT_MAX);
    const key = normalise(text);
    // Too short to be a capability ("Yes?"), or a standing row said again.
    if (text.length < 8 || !key || seen.has(key)) continue;
    const indexes = cited(q.refs);
    const same = byKey.get(key);
    if (same) {
      finish(same, indexes);
      if (KIND_RANK[q.kind] < KIND_RANK[same.kind]) same.kind = q.kind;
      continue;
    }
    if (rows.length >= CAPABILITY_DRAFTED_MAX) continue;
    const rawArea = q.area.replace(/\s+/g, " ").trim().slice(0, CAPABILITY_AREA_MAX).trim() || "General";
    const areaKey = rawArea.toLowerCase();
    if (!areas.has(areaKey)) areas.set(areaKey, rawArea);
    const row: CapabilityQuestion = { id: "", text, refs: [], kind: q.kind, area: areas.get(areaKey)! };
    finish(row, indexes);
    byKey.set(key, row);
    rows.push(row);
  }
  const areaOrder = [...areas.values()];
  const out = areaOrder.flatMap((area) => rows.filter((r) => r.area === area));
  out.forEach((r, i) => (r.id = `q${i + 1}`));
  return [...standing, ...out];
}

const KIND_RANK: Record<CapabilityQuestionKind, number> = { shall: 0, should: 1, may: 2, standing: 3 };

/**
 * BL-STAB-13h — the rows a person added by hand survive a rebuild: each
 * is put back, with its id, unless the rebuilt set already has a row
 * with the same wording. They sit after the extracted rows; the page
 * groups rows by area. Pure.
 */
export function keepAddedRows(previous: readonly CapabilityQuestion[], next: readonly CapabilityQuestion[]): CapabilityQuestion[] {
  const seen = new Set(next.map((q) => normalise(q.text)));
  const kept = previous.filter((q) => q.added && !seen.has(normalise(q.text)));
  return [...next, ...kept];
}

/** The row numbers (1-based, in the matrix's order) of the rows with no answer. Pure. */
export function unansweredRowNumbers(questions: readonly Pick<CapabilityQuestion, "id">[], answers: Readonly<Record<string, unknown>>): number[] {
  return questions.flatMap((q, i) => (answers[q.id] ? [] : [i + 1]));
}

/**
 * After a rebuild, keep an answer when its row still exists: standing
 * rows by id; extracted rows by text (ids are re-numbered), and
 * (BL-STAB-13c) failing that by covering exactly the same requirements,
 * since the AI rarely words a row the same way twice. BL-STAB-13d: the
 * same rule carries whatever else is kept per row (a partner's answers,
 * who entered them, the row's comment), so nothing lands on another row
 * when the ids are re-numbered.
 */
export function carryOverAnswers<A = CapabilityAnswer>(
  previousQuestions: readonly CapabilityQuestion[],
  previousAnswers: Readonly<Record<string, A>>,
  nextQuestions: readonly CapabilityQuestion[],
): Record<string, A> {
  const byText = new Map<string, A>();
  for (const q of previousQuestions) {
    const a = previousAnswers[q.id];
    if (a) byText.set(q.kind === "standing" ? q.id : normalise(q.text), a);
  }
  const byRefs = new Map<string, A | null>();
  for (const q of previousQuestions) {
    const a = previousAnswers[q.id];
    if (!a || q.kind === "standing" || q.refs.length === 0) continue;
    const key = refsKey(q.refs);
    // Two earlier rows over the same requirements: no telling which answer is meant.
    byRefs.set(key, byRefs.has(key) ? null : a);
  }
  const out: Record<string, A> = {};
  for (const q of nextQuestions) {
    const a = byText.get(q.kind === "standing" ? q.id : normalise(q.text)) ?? (q.kind !== "standing" && q.refs.length > 0 ? byRefs.get(refsKey(q.refs)) : null);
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

function refsKey(refs: readonly string[]): string {
  return [...refs].sort().join("|");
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
