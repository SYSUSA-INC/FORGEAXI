/**
 * BL-AI-TELEMETRY — stable feature keys for AI calls.
 *
 * Every completeForTenant call declares which product surface it serves.
 * Keys are stored verbatim in ai_call_log.feature, so treat them as an
 * append-only vocabulary: add new keys freely, never rename one that has
 * shipped (historical rows would orphan). Labels are for the admin UI.
 *
 * No "server-only" here on purpose — this is a pure constants module
 * that both the gateway and UI can import.
 */
export const AI_FEATURES = {
  opportunity_brief: "Opportunity brief",
  pipeline_brief: "Pipeline brief",
  section_draft: "Section draft",
  section_chat: "Section chat",
  proposal_scan: "Health scan (on demand)",
  proposal_scan_background: "Health scan (background)",
  compliance_preflight: "Compliance pre-flight",
  compliance_automap: "Compliance auto-map",
  winner_analysis: "Winner analysis",
  protest_viability: "Protest viability",
  solicitation_extract: "Solicitation extraction",
  solicitation_review: "Solicitation AI review",
  capability_questions: "Capability matrix: required capabilities",
  capability_suggestions: "Capability suggested answers",
  company_model: "Company model",
  lessons_extract: "Lessons from an outcome",
  question_generator: "Question generator",
  ebuy_extract: "eBuy extraction",
  gsa_extract: "GSA extraction",
  // BL-SCOUT-INBOX — the bids in an email a portal sent the company.
  inbound_bids: "Portal email reading",
  // BL-SCOUT-PORTAL-LOGIN part 2b — finding a signed-in portal's list and reading it.
  portal_read: "Portal reading",
  // BL-NAV-LIFECYCLE 6c-2 — what a reply to a submission is, in two lines.
  delivery_reply: "Submission reply reading",
  analysis_report: "Analysis Report",
  image_ocr: "Image OCR",
  knowledge_classify: "Knowledge classification",
  knowledge_extract: "Knowledge extraction",
  loss_intelligence: "Loss intelligence narrative",
  // BL-NAV-LIFECYCLE 3b — the ranked partner list, a reason per firm from the search's facts.
  partner_rank: "Partner ranking",
  // BL-NAV-LIFECYCLE 3c-2 — the partner rating, a reason per partner from its answers.
  partner_rate: "Partner rating",
  // BL-NAV-LIFECYCLE 4c-1 — the bid charter draft, every claim citing a fact.
  plan_charter_draft: "Plan charter draft",
  // BL-AIP-4 — embedding calls were never metered before.
  embedding: "Embeddings (indexing)",
  embedding_query: "Embeddings (query)",
  // BL-AIP-6 — AI colour-team pre-review when a review starts.
  review_preflight: "Colour-team pre-review",
  // BL-AIP-5b — proposal outline (sections, page limits, due date,
  // proposed themes) read from the solicitation's Section L.
  proposal_bootstrap: "Outline from Section L",
  // BL-AIP-7b — the nightly scout's pursue / watch / skip triage of a
  // SAM.gov notice or an expiring watchlisted award.
  opportunity_triage: "Opportunity triage (scout)",
  // BL-AIP-7d — a question typed into the ⌘K palette, answered from the
  // org's own Brain with citations.
  brain_answer: "Brain answer (⌘K)",
  // BL-AIP-7d part ii — a starting setup (capability statement, scout
  // keywords, target agencies) proposed from the SAM.gov registration.
  onboarding_assist: "Onboarding assistant",
  // BL-FB-GEN-GRAPHICS — diagrams a section would benefit from, proposed
  // from its own text as small node/edge specs.
  graphics_suggest: "Graphics suggestions",
  review_summary: "Colour-team round summary",
  // BL-AIX Phase 1e-2 — drafts of a public RFP's gold-set annotations for
  // the proposal expert to review (platform admins only).
  gold_annotate: "Gold-set annotation drafts",
  // BL-AIX Phase 1h-2 — the golden eval's rubric judge, calibrated
  // against the organization's own experts.
  draft_judge: "Draft quality judge",
  // BL-AIX Phase 2b — Sections L and M read into volumes, page limits,
  // format rules, factors and their order.
  solicitation_structure: "Sections L and M",
  // BL-NAV-LIFECYCLE 5b — the web research step before "draft all sections":
  // public sources about the customer, each cited by URL.
  develop_research: "Draft research (web)",
  // BL-STAB-5b — a Q&A file the rules could not read, read by the AI; and
  // what the response should change because of each answer.
  qa_read: "Q&A reading",
  qa_suggest: "Q&A suggestions",
  // BL-STAB-3c — a New Solicitation file label the rules left unsure.
  file_label_check: "File label check",
} as const;

export type AiFeature = keyof typeof AI_FEATURES;

/**
 * BL-STAB-3c — features that are free to the company (owner, 2026-12-11,
 * decision 19): no monthly AI request is charged for them, and they do
 * not count toward, nor are refused by, a person's monthly cap. Their
 * tokens still count, and the call log still lists them.
 */
export const UNCOUNTED_AI_FEATURES: readonly AiFeature[] = ["file_label_check"];

/** Human label for a stored feature key; falls back to the raw key. */
/**
 * Features no longer called, kept only so past call-log and usage rows
 * still read by name. BL-STAB-14b item 1 (2026-12-10) retired the older
 * per-document capability scoring.
 */
const RETIRED_AI_FEATURES: Record<string, string> = {
  capability_matrix: "Requirement scoring (per document, retired)",
};

export function aiFeatureLabel(key: string): string {
  return (AI_FEATURES as Record<string, string>)[key] ?? RETIRED_AI_FEATURES[key] ?? key;
}
