import type { CapabilityQuestion } from "@/lib/capability-matrix-types";
import { CAPABILITY_ANSWER_LABELS, CAPABILITY_ANSWER_VALUES } from "@/lib/capability-matrix-types";
import { CAPABILITY_SUGGESTION_KNOWLEDGE_LIMIT } from "@/lib/capability-suggestions";
import { COMPLIANCE_KIND_LABELS, type ComplianceItem } from "@/lib/compliance-matrix-types";

/**
 * BL-CAP-MATRIX phase C — the prompt that suggests answers to the
 * questions the matrix and earlier questionnaires left open, from the
 * organisation's past performance and knowledge base. Pure: strings only.
 */
const BODY_MAX = 600;
const PP_MAX = 30;

export type SuggestionPastPerformance = {
  id: string;
  customer: string;
  contract: string;
  value: string;
  periodStart: string;
  periodEnd: string;
  description: string;
};

export type SuggestionKnowledgeEntry = {
  id: string;
  kind: string;
  title: string;
  body: string;
  tags: string[];
};

export function buildCapabilitySuggestionsPrompt(input: {
  opportunity: {
    title: string;
    agency: string;
    naicsCode: string;
    setAside: string;
    placeOfPerformance: string;
    incumbent: string;
  };
  questions: CapabilityQuestion[];
  /** BL-COMPLIANCE-OPP — the compliance items with no answer, suggested in the same request. */
  complianceItems?: Pick<ComplianceItem, "id" | "kind" | "text">[];
  pastPerformance: SuggestionPastPerformance[];
  knowledgeEntries: SuggestionKnowledgeEntry[];
  /** BL-COMPANY-MODEL 1c — the approved company model's capabilities, cited as "model:<ref>". */
  companyCapabilities?: { ref: string; name: string; description: string; strength: string }[];
}): { system: string; messages: { role: "user"; content: string }[] } {
  const scale = CAPABILITY_ANSWER_VALUES.map((v) => `- ${v}: ${CAPABILITY_ANSWER_LABELS[v]}`).join("\n");
  const system = `You are a capture analyst for a US government contractor. A bid team has capability questions about a solicitation; you suggest an answer to each one FROM THE EVIDENCE GIVEN, so the team can confirm or correct it.

Answer scale:
${scale}

Rules:
- Use only the past performance and knowledge entries given. Never assume a capability the evidence does not show.
- "have_proven" needs a source: cite it in "sources" as "pp:<id>", "knowledge:<id>" or "model:<ref>", exactly as given. Without a source, the most you may suggest is "have_unproven" or "partial".
- The company model is the approved account of what the company does; a capability it marks proven supports "have_proven", one marked unproven or partial supports at most that answer.
- Suggest "gap_none" when the evidence shows the company has not done this kind of work. Suggest "na" only when the question plainly does not apply to a company like this one.
- Skip a question when the evidence says nothing about it. Fewer, grounded suggestions beat guesses.
- "evidence" is one line naming the contract or entry and the fact in it. "reason" is one sentence on why that answer.
- Compliance items are what the submission must contain or obey to be accepted. In "compliance", suggest "can_meet", "cannot_meet" or "na" for an item ONLY when a source given shows it (an active registration, a certification held, a set-aside status, a clearance); cite the source in "sources" and say why in "reason". Leave out every item the evidence says nothing about: most forms, page limits and format rules are for a person to answer. An empty "compliance" list is a correct answer.`;

  const pp = input.pastPerformance
    .slice(0, PP_MAX)
    .map(
      (p) =>
        `- id=pp:${p.id} | ${p.customer || "unknown customer"} | ${p.contract || "unnamed contract"} | ${p.value || "value n/a"} | ${p.periodStart || "?"} to ${p.periodEnd || "?"}\n  ${p.description.replace(/\n/g, " ").slice(0, BODY_MAX) || "(no description)"}`,
    )
    .join("\n");
  const kb = input.knowledgeEntries
    .slice(0, CAPABILITY_SUGGESTION_KNOWLEDGE_LIMIT)
    .map(
      (e) =>
        `- id=knowledge:${e.id} | kind=${e.kind} | tags=${e.tags.join(",") || "(none)"} | title="${e.title}"\n  ${e.body.replace(/\n/g, " ").slice(0, BODY_MAX)}`,
    )
    .join("\n");
  const qs = input.questions
    .map((q) => `- id=${q.id} | ${q.kind} | ${q.area} | ${q.text}${q.refs.length ? ` [${q.refs.join(", ")}]` : ""}`)
    .join("\n");

  const items = (input.complianceItems ?? []).map((i) => `- id=${i.id} | ${COMPLIANCE_KIND_LABELS[i.kind]} | ${i.text}`).join("\n");

  const model = (input.companyCapabilities ?? [])
    .map((c) => `- id=model:${c.ref} | ${c.strength} | ${c.name}: ${c.description.replace(/\n/g, " ").slice(0, BODY_MAX)}`)
    .join("\n");

  const user = `Opportunity: ${input.opportunity.title}
Agency: ${input.opportunity.agency || "unknown"} · NAICS: ${input.opportunity.naicsCode || "unknown"} · Set-aside: ${input.opportunity.setAside || "none stated"}
Place of performance: ${input.opportunity.placeOfPerformance || "unknown"} · Incumbent: ${input.opportunity.incumbent || "unknown"}

Company model capabilities (${input.companyCapabilities?.length ?? 0}):
${model || "(no approved company model)"}

Past performance (${input.pastPerformance.length}):
${pp || "(none on file)"}

Knowledge entries (${input.knowledgeEntries.length}):
${kb || "(none)"}

Questions (${input.questions.length}):
${qs || "(none open)"}

Compliance items (${input.complianceItems?.length ?? 0}):
${items || "(none open)"}

Suggest an answer for each question and each compliance item the evidence supports.`;

  return { system, messages: [{ role: "user", content: user }] };
}
