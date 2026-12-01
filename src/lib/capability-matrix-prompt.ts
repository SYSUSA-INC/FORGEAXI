import type { SolicitationRequirement } from "@/db/schema";
import { CAPABILITY_DRAFTED_MAX, CAPABILITY_DRAFTED_MIN, STANDING_QUESTIONS } from "@/lib/capability-matrix-types";

/**
 * BL-CAP-MATRIX — the prompt that drafts capability questions from a
 * parsed solicitation. Pure: builds strings only.
 */
const REQUIREMENTS_MAX = 150;
const REQUIREMENT_TEXT_MAX = 300;
const SUMMARY_MAX = 2_500;

export function buildCapabilityQuestionsPrompt(input: {
  opportunity: {
    title: string;
    agency: string;
    naicsCode: string;
    setAside: string;
    placeOfPerformance: string;
    incumbent: string;
    description: string;
  };
  requirements: SolicitationRequirement[];
  sectionLSummary: string;
  sectionMSummary: string;
}): { system: string; messages: { role: "user"; content: string }[] } {
  const shallFirst = [...input.requirements].sort(
    (a, b) => rank(a.kind) - rank(b.kind),
  );
  const reqLines = shallFirst
    .slice(0, REQUIREMENTS_MAX)
    .map((r) => `- [${r.ref}] (${r.kind}) ${r.text.slice(0, REQUIREMENT_TEXT_MAX)}`)
    .join("\n");
  const standing = STANDING_QUESTIONS.map((q) => `- ${q.text}`).join("\n");

  const system = `You are a capture analyst for a US government contractor. From a solicitation's requirements you extract the capability matrix: the capabilities the solicitation requires of a bidder, which a bid team assesses its company against before deciding to bid.

Rules:
- List between ${CAPABILITY_DRAFTED_MIN} and ${CAPABILITY_DRAFTED_MAX} required capabilities in "questions". Each "text" states one concrete thing the bidder must have or be able to do, as a short statement (for example "ServiceNow administrators certified as CSA, with 5 years of experience"), never as a question, and answerable Yes, Partial or No by a bid team.
- Group near-duplicate requirements into one required capability. Cite every requirement reference it covers in "refs", using the references exactly as given in brackets.
- "kind" is the strongest requirement kind it covers: shall over should over may.
- "area" is a short grouping label such as Security, Staffing, Technical, Delivery, Reporting, Past performance, Transition.
- Do not repeat these standing capabilities, which are on every matrix already:
${standing}
- Do not invent requirements. If the text gives too little to list ${CAPABILITY_DRAFTED_MIN}, list fewer.`;

  const user = `Opportunity: ${input.opportunity.title}
Agency: ${input.opportunity.agency || "unknown"}
NAICS: ${input.opportunity.naicsCode || "unknown"} · Set-aside: ${input.opportunity.setAside || "none stated"}
Place of performance: ${input.opportunity.placeOfPerformance || "unknown"} · Incumbent: ${input.opportunity.incumbent || "unknown"}

Description:
${input.opportunity.description.slice(0, SUMMARY_MAX) || "(none)"}

Section L (instructions) summary:
${input.sectionLSummary.slice(0, SUMMARY_MAX) || "(none)"}

Section M (evaluation) summary:
${input.sectionMSummary.slice(0, SUMMARY_MAX) || "(none)"}

Requirements (${input.requirements.length} total; shall first):
${reqLines || "(none)"}

Extract the required capabilities.`;

  return { system, messages: [{ role: "user", content: user }] };
}

function rank(kind: SolicitationRequirement["kind"]): number {
  return kind === "shall" ? 0 : kind === "should" ? 1 : 2;
}
