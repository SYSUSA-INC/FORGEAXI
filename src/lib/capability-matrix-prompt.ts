import type { SolicitationRequirement } from "@/db/schema";
import { requirementCiteKey, STANDING_QUESTIONS } from "@/lib/capability-matrix-types";
import { COMPLIANCE_KINDS } from "@/lib/compliance-matrix-types";

/**
 * BL-CAP-MATRIX — the prompt that extracts the required capabilities
 * from a parsed solicitation. Pure: builds strings only.
 *
 * BL-COMPLIANCE-OPP — the same request returns the compliance items too
 * (owner, 2026-12-02: "AI runs once and populates both"): a requirement
 * that asks nothing of capability is a compliance item, not a catch-all
 * capability row.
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
/** How many already-listed compliance items a request is shown. */
const COMPLIANCE_LISTED_MAX = 60;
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
  /** BL-COMPLIANCE-OPP — compliance items the matrix has without AI (standing rows, Section L as already read); not to be repeated. */
  complianceListed?: string[];
}): { system: string; messages: { role: "user"; content: string }[] } {
  const fromDescription = input.requirements.length === 0;
  const reqLines = input.requirements
    .map((r, i) => `- [${requirementCiteKey((input.offset ?? 0) + i)}] (${r.kind}; ${r.ref.trim() || "no section given"}) ${r.text.slice(0, REQUIREMENT_TEXT_MAX)}`)
    .join("\n");
  const standing = STANDING_QUESTIONS.map((q) => `- ${q.text}`).join("\n");

  const listed = (input.complianceListed ?? []).slice(0, COMPLIANCE_LISTED_MAX).map((t) => `- ${t}`).join("\n");

  const system = `You are a capture analyst for a US government contractor. From a solicitation's requirements you extract two lists a bid team works through before deciding to bid: the capability matrix (the capabilities the solicitation requires of a bidder, which the team assesses its company against) and the compliance matrix (what the submission itself must contain or obey to be accepted).

Rules:
- Each requirement you are given starts with its number in brackets ([R1], [R2], …), then its kind and the section of the solicitation it sits in. Cover every requirement: each number must appear in the "refs" of exactly one row, either one capability in "questions" or one item in "compliance", never both. There is no limit on how many rows you list; do not leave a requirement out to keep a list short.
- "questions" are the required capabilities. Each "text" states one concrete thing the bidder must have or be able to do, as a short statement (for example "ServiceNow administrators certified as CSA, with 5 years of experience"), never as a question, and answerable Yes, Partial or No by a bid team.
- Put requirements that ask for the same capability into one row; keep different capabilities in different rows. Cite every requirement it covers in "refs" by its number, exactly as given in brackets (for example "R12"), never by its section: several requirements can share a section. Every row cites at least one number.
- "kind" of a capability is the strongest requirement kind it covers: shall over should over may.
- "area" is a short grouping label. Use one of these when it fits: ${CAPABILITY_AREAS.join(", ")}. Otherwise a label of one to three words.
- Do not repeat these standing capabilities, which are on every matrix already:
${standing}
- "compliance" holds every requirement that asks nothing of the bidder's capability and instead says what the submission must contain or obey: a document or attachment to include, a form to sign or a certification to make, a volume and its page limit, a format rule, a submission rule (the due date, the method, the copies), an eligibility condition. Each is its own item, never folded into a capability such as "Proposal submitted in the required format". "text" is a short statement a team can answer Can meet or Cannot meet (for example "Signed SF 1449 included"); "kind" is one of ${COMPLIANCE_KINDS.join(", ")}; "refs" cites its requirement numbers as above. Return an empty list when the requirements hold none.
- Do not repeat these compliance items, which are on the matrix already:
${listed || "- (none)"}
- Do not invent requirements.
- When no requirements are given, extract the required capabilities and the compliance items from the description instead, with empty "refs"; if it states none, return the one or two capabilities it implies and no more.`;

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

Extract the required capabilities and the compliance items.`;

  return { system, messages: [{ role: "user", content: user }] };
}

