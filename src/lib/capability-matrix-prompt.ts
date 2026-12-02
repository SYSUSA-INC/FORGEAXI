import type { SolicitationRequirement } from "@/db/schema";
import { requirementCiteKey, STANDING_QUESTIONS } from "@/lib/capability-matrix-types";

/**
 * BL-CAP-MATRIX — the prompt that extracts the required capabilities
 * from a parsed solicitation. Pure: builds strings only.
 *
 * BL-STAB-13c — one call reads one batch of requirements (the caller
 * splits them, `capabilityBatches`), and every requirement of the batch
 * must land in a row, so a long solicitation is covered whole instead of
 * being cut at 150 requirements and 20 rows. With no requirements at all
 * the notice's description is read instead.
 */
const REQUIREMENT_TEXT_MAX = 400;
/** Areas offered to every batch, so separate calls group alike. */
export const CAPABILITY_AREAS = ["Technical", "Staffing", "Security", "Management", "Transition", "Delivery", "Reporting", "Quality", "Past performance", "Certifications", "Pricing", "Compliance"] as const;
const SUMMARY_MAX = 2_500;
/** How much of the notice is read when it is all there is. */
const DESCRIPTION_ALONE_MAX = 12_000;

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
  /** This call's batch, in the solicitation's order. Empty: read the description instead. */
  requirements: SolicitationRequirement[];
  /** Which batch this is, when the requirements were split. */
  batch?: { index: number; count: number; total: number };
  /** BL-STAB-13i — where this batch starts in the whole list, so each requirement keeps one number (R1, R2, …) across batches. */
  offset?: number;
  sectionLSummary: string;
  sectionMSummary: string;
}): { system: string; messages: { role: "user"; content: string }[] } {
  const fromDescription = input.requirements.length === 0;
  const reqLines = input.requirements
    .map((r, i) => `- [${requirementCiteKey((input.offset ?? 0) + i)}] (${r.kind}; ${r.ref.trim() || "no section given"}) ${r.text.slice(0, REQUIREMENT_TEXT_MAX)}`)
    .join("\n");
  const standing = STANDING_QUESTIONS.map((q) => `- ${q.text}`).join("\n");

  const system = `You are a capture analyst for a US government contractor. From a solicitation's requirements you extract the capability matrix: the capabilities the solicitation requires of a bidder, which a bid team assesses its company against before deciding to bid.

Rules:
- List the required capabilities in "questions". Each requirement you are given starts with its number in brackets ([R1], [R2], …), then its kind and the section of the solicitation it sits in. Cover every requirement: each number must appear in the "refs" of exactly one capability. There is no limit on how many you list; do not leave a requirement out to keep the list short. Each "text" states one concrete thing the bidder must have or be able to do, as a short statement (for example "ServiceNow administrators certified as CSA, with 5 years of experience"), never as a question, and answerable Yes, Partial or No by a bid team.
- Put requirements that ask for the same capability into one row; keep different capabilities in different rows. Cite every requirement it covers in "refs" by its number, exactly as given in brackets (for example "R12"), never by its section: several requirements can share a section. Every capability cites at least one number.
- "kind" is the strongest requirement kind it covers: shall over should over may.
- "area" is a short grouping label. Use one of these when it fits: ${CAPABILITY_AREAS.join(", ")}. Otherwise a label of one to three words.
- Do not repeat these standing capabilities, which are on every matrix already:
${standing}
- Do not invent requirements. A requirement that asks nothing of the bidder's capability (a form to sign, a page limit, a due date) goes in one row for its area, such as "Proposal submitted in the required format", still citing its number.
- When no requirements are given, extract the required capabilities from the description instead, with empty "refs"; if it states none, return the one or two it implies and no more.`;

  const user = `Opportunity: ${input.opportunity.title}
Agency: ${input.opportunity.agency || "unknown"}
NAICS: ${input.opportunity.naicsCode || "unknown"} · Set-aside: ${input.opportunity.setAside || "none stated"}
Place of performance: ${input.opportunity.placeOfPerformance || "unknown"} · Incumbent: ${input.opportunity.incumbent || "unknown"}

Description:
${input.opportunity.description.slice(0, fromDescription ? DESCRIPTION_ALONE_MAX : SUMMARY_MAX) || "(none)"}

Section L (instructions) summary:
${input.sectionLSummary.slice(0, SUMMARY_MAX) || "(none)"}

Section M (evaluation) summary:
${input.sectionMSummary.slice(0, SUMMARY_MAX) || "(none)"}

${
    fromDescription
      ? "Requirements: none parsed. Extract from the description above."
      : `Requirements${input.batch && input.batch.count > 1 ? ` (part ${input.batch.index + 1} of ${input.batch.count}; ${input.requirements.length} of ${input.batch.total})` : ` (${input.requirements.length})`}:
${reqLines}`
  }

Extract the required capabilities.`;

  return { system, messages: [{ role: "user", content: user }] };
}

