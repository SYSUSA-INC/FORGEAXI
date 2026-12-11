import { z } from "zod";
import type { SolicitationRequirement } from "@/db/schema";
import {
  CAPABILITY_QUESTION_TEXT_MAX,
  CAPABILITY_REFS_MAX,
  CAPABILITY_SOURCE_TEXT_MAX,
  CAPABILITY_SOURCES_MAX,
  carryOverAnswers,
  draftedQuestionSchema,
  requirementCiteKey,
  type CapabilityQuestion,
  type CapabilitySource,
  type CapabilitySuggestionSource,
} from "@/lib/capability-matrix-types";
import type { SectionLStructure } from "@/lib/solicitation-lm";

/**
 * BL-COMPLIANCE-OPP — the opportunity's compliance matrix: what the
 * submission must contain or obey to be accepted (documents, forms,
 * volumes and page limits, format rules, submission rules, eligibility).
 * Pure types and logic (no DB, no AI). The rows come from three places:
 * the same AI run that builds the capability matrix, the Section L
 * structure read when the solicitation was analysed (no AI here), and a
 * few standing rows that apply to every bid.
 */

export const COMPLIANCE_KINDS = ["document", "form", "volume", "format", "submission", "eligibility"] as const;
export type ComplianceItemKind = (typeof COMPLIANCE_KINDS)[number];

export const COMPLIANCE_KIND_LABELS: Record<ComplianceItemKind, string> = {
  document: "Document or attachment",
  form: "Form or certification",
  volume: "Volume and page limit",
  format: "Format rule",
  submission: "Submission rule",
  eligibility: "Eligibility",
};

/** Where a row came from: the AI run, Section L as already read, or a standing row ("standing: not from the document"). */
export type ComplianceItemOrigin = "ai" | "section_l" | "standing";

export type ComplianceItem = {
  /** "cs1".. standing, "l1".. from Section L, "c1".. from the AI run, "u…" added by hand. */
  id: string;
  text: string;
  kind: ComplianceItemKind;
  /** The section reference(s) the row was read from; empty for standing rows. */
  refs: string[];
  /** The sentence of the solicitation the row was read from, when there is one. */
  quote: string;
  origin: ComplianceItemOrigin;
  /** A row a person added by hand; a rebuild keeps it. */
  added?: boolean;
  /** The requirements an AI row covers, as on a capability row; they count toward "every requirement lands once". */
  sources?: CapabilitySource[];
};

/** Before the decision. */
export const COMPLIANCE_ANSWER_VALUES = ["can_meet", "cannot_meet", "na"] as const;
export type ComplianceAnswerValue = (typeof COMPLIANCE_ANSWER_VALUES)[number];
export const COMPLIANCE_ANSWER_LABELS: Record<ComplianceAnswerValue, string> = { can_meet: "Can meet", cannot_meet: "Cannot meet", na: "N/A" };

export type ComplianceAnswer = { value: ComplianceAnswerValue; note: string; updatedAt: string; updatedByUserId: string };

/** At red review, before submission: no N/A. */
export const COMPLIANCE_FINAL_VALUES = ["met", "not_met"] as const;
export type ComplianceFinalValue = (typeof COMPLIANCE_FINAL_VALUES)[number];
export type ComplianceFinalAnswer = { value: ComplianceFinalValue; note: string; updatedAt: string; updatedByUserId: string };

/** An answer ForgeAXI proposes. It never counts until a person confirms it. */
export type ComplianceSuggestion = {
  value: ComplianceAnswerValue;
  reason: string;
  sources: CapabilitySuggestionSource[];
  suggestedAt: string;
};

export const COMPLIANCE_NOTE_MAX = 1_000;
export const COMPLIANCE_QUOTE_MAX = 600;
export const COMPLIANCE_REASON_MAX = 300;
/** A guard against a runaway answer, as on the capability matrix. */
export const COMPLIANCE_DRAFTED_MAX = 400;

/** On every opportunity's matrix. `needsSetAside`: only where the opportunity has a set-aside. */
export const STANDING_COMPLIANCE_ITEMS: ReadonlyArray<{ id: string; kind: ComplianceItemKind; text: string; needsSetAside?: boolean }> = [
  { id: "cs1", kind: "submission", text: "Submitted by the due date and time" },
  { id: "cs2", kind: "eligibility", text: "SAM.gov registration active" },
  { id: "cs3", kind: "eligibility", text: "Eligible for the set-aside", needsSetAside: true },
];
/** The standing row that states a company fact, so the last bid's answer is a fair starting point. */
export const CARRY_STANDING_COMPLIANCE_IDS: ReadonlySet<string> = new Set(["cs2"]);

const draftedComplianceItem = z.object({
  text: z.string().max(4_000),
  refs: z.array(z.string().max(200)).max(300),
  kind: z.enum(COMPLIANCE_KINDS).catch("document"),
});

/**
 * What one Build request returns: the capability rows and the compliance
 * items, read from the same requirements. Either list may be empty (a
 * part that is all forms and page limits has no capability in it), and
 * `compliance` may be absent.
 */
export const draftedBuildSchema = z.object({
  questions: z.array(draftedQuestionSchema.shape.questions.element).max(300),
  compliance: z.array(draftedComplianceItem).max(300).default([]),
});
export type DraftedBuild = z.infer<typeof draftedBuildSchema>;
export type DraftedComplianceItems = DraftedBuild["compliance"];

function normalise(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

function oneLine(text: string, max: number): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max);
}

/** The Section L structure as rows, in its own order: volumes, format rules, submission rules. Pure; no AI. */
export function sectionLItems(sectionL: SectionLStructure | null | undefined): Omit<ComplianceItem, "id">[] {
  if (!sectionL) return [];
  const out: Omit<ComplianceItem, "id">[] = [];
  for (const v of sectionL.volumes ?? []) {
    const name = oneLine(v.name ?? "", 200);
    if (!name) continue;
    const limit = v.pageLimit != null ? `${v.pageLimit} pages` : oneLine(v.pageLimitText ?? "", 120) || "no page limit stated";
    const contents = oneLine(v.contents ?? "", 160);
    out.push({ text: oneLine(`${name}: ${limit}${contents ? `; ${contents}` : ""}`, CAPABILITY_QUESTION_TEXT_MAX), kind: "volume", refs: [], quote: oneLine(v.quote ?? "", COMPLIANCE_QUOTE_MAX), origin: "section_l" });
  }
  for (const [kind, rules] of [["format", sectionL.formatRules ?? []], ["submission", sectionL.submission ?? []]] as const) {
    for (const r of rules) {
      const text = oneLine(r.rule ?? "", CAPABILITY_QUESTION_TEXT_MAX);
      if (text.length >= 8) out.push({ text, kind, refs: [], quote: oneLine(r.quote ?? "", COMPLIANCE_QUOTE_MAX), origin: "section_l" });
    }
  }
  return out;
}

/** The rows that need no AI, as lines for the Build prompt's "already listed". Pure. */
export function alreadyListedCompliance(input: { sectionL: SectionLStructure | null | undefined; setAside: string }): string[] {
  return [
    ...STANDING_COMPLIANCE_ITEMS.filter((s) => !s.needsSetAside || input.setAside.trim()).map((s) => s.text),
    ...sectionLItems(input.sectionL).map((i) => i.text.slice(0, 200)),
  ];
}

/**
 * The full set of compliance items: the standing rows, the Section L
 * rows, then the AI's, with ids cs…, l1.., c1... An AI item that repeats
 * a row already listed is dropped (its requirements move to that row, so
 * they still count as covered). **Every requirement lands once:** a
 * requirement a capability row already cites (`taken`) is not cited
 * again here, and a requirement two compliance items cite stays with the
 * first. An AI item left citing nothing, on a Build that read
 * requirements, is dropped: nothing in the solicitation stands behind it.
 */
export function buildComplianceItems(input: {
  drafted: DraftedComplianceItems;
  requirements: readonly SolicitationRequirement[];
  sectionL: SectionLStructure | null | undefined;
  setAside: string;
  /** The capability rows of the same Build. */
  questions: readonly Pick<CapabilityQuestion, "sources">[];
}): ComplianceItem[] {
  const { requirements } = input;
  const byCite = new Map<string, number[]>();
  requirements.forEach((_, i) => byCite.set(requirementCiteKey(i).toLowerCase(), [i]));
  requirements.forEach((r, i) => {
    const ref = r.ref.trim().toLowerCase();
    if (!ref || /^r\d+$/.test(ref)) return;
    byCite.set(ref, [...(byCite.get(ref) ?? []), i]);
  });
  const taken = new Set<number>();
  const capabilitySources = input.questions.flatMap((q) => q.sources ?? []);
  requirements.forEach((r, i) => {
    if (capabilitySources.some((s) => s.ref === r.ref.trim() && s.text === r.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX))) taken.add(i);
  });

  const items: ComplianceItem[] = [];
  const byKey = new Map<string, ComplianceItem>();
  const indexes = new Map<ComplianceItem, number[]>();
  const push = (item: ComplianceItem) => {
    const key = normalise(item.text);
    if (!key || byKey.has(key)) return;
    byKey.set(key, item);
    items.push(item);
  };
  for (const s of STANDING_COMPLIANCE_ITEMS) {
    if (s.needsSetAside && !input.setAside.trim()) continue;
    push({ id: s.id, text: s.text, kind: s.kind, refs: [], quote: "", origin: "standing" });
  }
  sectionLItems(input.sectionL).forEach((i) => push({ ...i, id: "" }));

  const cite = (item: ComplianceItem, cited: number[]) => {
    const all = [...new Set([...(indexes.get(item) ?? []), ...cited])].sort((a, b) => a - b);
    indexes.set(item, all);
    for (const i of cited) taken.add(i);
    item.sources = all.slice(0, CAPABILITY_SOURCES_MAX).map((i) => ({ ref: requirements[i]!.ref.trim(), kind: requirements[i]!.kind, text: requirements[i]!.text.slice(0, CAPABILITY_SOURCE_TEXT_MAX) }));
    const refs = [...new Set(all.map((i) => requirements[i]!.ref.trim()).filter(Boolean))].slice(0, CAPABILITY_REFS_MAX);
    if (refs.length > 0) item.refs = refs;
    if (!item.quote && all.length > 0) item.quote = oneLine(requirements[all[0]!]!.text, COMPLIANCE_QUOTE_MAX);
  };
  let drafted = 0;
  for (const d of input.drafted) {
    const text = oneLine(d.text, CAPABILITY_QUESTION_TEXT_MAX);
    const key = normalise(text);
    if (text.length < 8 || !key) continue;
    const cited = [...new Set(d.refs.flatMap((c) => byCite.get(c.replace(/^[\s\[(]+|[\s\])]+$/g, "").toLowerCase()) ?? []))].filter((i) => !taken.has(i));
    const same = byKey.get(key);
    if (same) {
      if (cited.length > 0) cite(same, cited);
      continue;
    }
    if (requirements.length > 0 && cited.length === 0) continue;
    if (drafted >= COMPLIANCE_DRAFTED_MAX) continue;
    drafted += 1;
    const item: ComplianceItem = { id: "", text, kind: d.kind, refs: [], quote: "", origin: "ai" };
    push(item);
    cite(item, cited);
  }

  let l = 0;
  let c = 0;
  for (const item of items) {
    if (item.origin === "section_l") item.id = `l${++l}`;
    else if (item.origin === "ai") item.id = `c${++c}`;
  }
  return items;
}

/** The rows a person added by hand survive a rebuild, unless the rebuilt set says the same thing. Pure. */
export function keepAddedItems(previous: readonly ComplianceItem[], next: readonly ComplianceItem[]): ComplianceItem[] {
  const seen = new Set(next.map((i) => normalise(i.text)));
  return [...next, ...previous.filter((i) => i.added && !seen.has(normalise(i.text)))];
}

/**
 * After a rebuild, keep what was recorded on a row that still exists
 * (an answer, a final answer, a comment): the capability matrix's rule,
 * standing rows by id, the rest by wording, failing that by covering
 * exactly the same requirements.
 */
export function carryOverCompliance<A>(previous: readonly ComplianceItem[], kept: Readonly<Record<string, A>>, next: readonly ComplianceItem[]): Record<string, A> {
  const shape = (i: ComplianceItem): CapabilityQuestion => ({ id: i.id, text: i.text, refs: i.origin === "ai" ? i.refs : [], kind: i.origin === "standing" ? "standing" : "shall", area: "" });
  return carryOverAnswers<A>(previous.map(shape), kept, next.map(shape));
}

/** How many items are answered Can meet, Cannot meet and N/A, and how many have no answer. Pure. */
export function complianceCounts(items: readonly Pick<ComplianceItem, "id">[], answers: Readonly<Record<string, Pick<ComplianceAnswer, "value">>>): Record<ComplianceAnswerValue | "open", number> {
  const out = { can_meet: 0, cannot_meet: 0, na: 0, open: 0 };
  for (const i of items) out[answers[i.id]?.value ?? "open"] += 1;
  return out;
}

/** What the model returns for the compliance items the evidence speaks to. */
export const aiComplianceSuggestionSchema = z
  .array(
    z.object({
      itemId: z.string().max(12),
      value: z.enum(COMPLIANCE_ANSWER_VALUES),
      reason: z.string().max(600),
      sources: z.array(z.string().max(80)).max(6),
    }),
  )
  .max(60)
  .default([]);

/**
 * Keep only suggestions for open items that exist, each with at least
 * one source from the evidence the prompt showed: a suggestion nothing
 * on file supports is not made (most forms and format rules: a person
 * answers those).
 */
export function acceptComplianceSuggestions(input: {
  parsed: z.infer<typeof aiComplianceSuggestionSchema>;
  items: readonly Pick<ComplianceItem, "id">[];
  allowed: ReadonlyMap<string, { kind: "knowledge" | "past_performance" | "model"; label: string }>;
  now: string;
}): Record<string, ComplianceSuggestion> {
  const ids = new Set(input.items.map((i) => i.id));
  const out: Record<string, ComplianceSuggestion> = {};
  for (const s of input.parsed) {
    if (!ids.has(s.itemId) || out[s.itemId]) continue;
    const sources: CapabilitySuggestionSource[] = [];
    for (const raw of s.sources) {
      const ref = raw.trim();
      const a = input.allowed.get(ref);
      if (a && !sources.some((x) => x.ref === ref)) sources.push({ kind: a.kind, ref, label: a.label });
    }
    if (sources.length === 0) continue;
    out[s.itemId] = { value: s.value, reason: oneLine(s.reason, COMPLIANCE_REASON_MAX), sources, suggestedAt: input.now };
  }
  return out;
}

/** The most recent answer to a carry-over standing row on an earlier opportunity's matrix (most recent first). Pure. */
export function suggestFromPriorCompliance(input: {
  items: readonly Pick<ComplianceItem, "id">[];
  prior: readonly { opportunityId: string; title: string; answers: Record<string, ComplianceAnswer> }[];
  now: string;
}): Record<string, ComplianceSuggestion> {
  const out: Record<string, ComplianceSuggestion> = {};
  for (const item of input.items) {
    if (!CARRY_STANDING_COMPLIANCE_IDS.has(item.id)) continue;
    const hit = input.prior.find((p) => p.answers[item.id]);
    const a = hit?.answers[item.id];
    if (!hit || !a) continue;
    out[item.id] = {
      value: a.value,
      reason: `Answered on ${hit.title || "an earlier opportunity"} on ${a.updatedAt.slice(0, 10)}; a company fact like this one usually carries over.`,
      sources: [{ kind: "prior", ref: hit.opportunityId, label: hit.title || "Earlier compliance matrix" }],
      suggestedAt: input.now,
    };
  }
  return out;
}
