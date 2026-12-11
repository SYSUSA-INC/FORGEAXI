/**
 * BL-STAB-15 — AI work a person starts runs as a background job
 * (`docs/design/BL-STAB-15_BACKGROUND_AI.md`). The pure rules: which job
 * kinds are AI work, how long a run may take before it is presumed dead,
 * how many runs a click may cost, and the shape the page and the ribbon
 * read. No database here, so the client can import the types.
 */

export const AI_JOB_KINDS = [
  "opportunity_analysis",
  "capability_matrix_build",
  // BL-STAB-15 part 2a (drizzle/0190).
  "opportunity_brief",
  "capability_suggest",
  "solicitation_review",
  "solicitation_questions",
  // BL-STAB-15 part 2b (drizzle/0191).
  "charter_draft",
  "pipeline_brief",
  // BL-STAB-15 part 3a (drizzle/0192).
  "proposal_outline",
  "proposal_scan",
  "proposal_mine",
  "review_summary",
  // BL-STAB-15 part 3b (drizzle/0193): exports, not AI, but long and stored.
  "proposal_pdf",
  "proposal_docx",
  "proposal_crosswalk",
  // BL-STAB-15 part 3c (drizzle/0194): the Outcome tab.
  "proposal_protest",
  "proposal_winner",
  "proposal_lessons",
  // BL-STAB-15 part 3d (drizzle/0195): the compliance pre-flight.
  "proposal_preflight",
  // BL-STAB-15 part 4a (drizzle/0196): the Scout's searches and "Read the bids".
  "scout_run",
  "inbound_email_read",
  // BL-CREATE-UPLOAD part 2 (drizzle/0200): Create's "Analyze".
  "solicitation_read",
  // BL-STAB-15 part 5b (drizzle/0214): the knowledge base's long buttons.
  "knowledge_extraction",
  "knowledge_embed",
  "knowledge_reclassify",
  "knowledge_embed_entries",
  "knowledge_embed_artifacts",
  // BL-STAB-15 part 5b-2 (drizzle/0215).
  "knowledge_approve_all",
  // BL-STAB-15 part 5c (drizzle/0216): Settings and AI Engine.
  "company_model_build",
  "golden_eval",
  // BL-SCOUT-PORTAL-LOGIN part 2a (drizzle/0219): a portal's Test sign-in (and its read, part 2b).
  "portal_read",
  // BL-STAB-5b (drizzle/0227): the Q&A panel's "Suggest changes".
  "qa_suggest",
] as const;
export type AiJobKind = (typeof AI_JOB_KINDS)[number];

export function isAiJobKind(kind: string): kind is AiJobKind {
  return (AI_JOB_KINDS as readonly string[]).includes(kind);
}

/**
 * Decision B (owner, 2026-12-03): "Retry once automatically". A click
 * costs at most two runs; the second is a new AI request like any other.
 */
export const AI_JOB_MAX_ATTEMPTS = 2;

/** Pages that start AI jobs allow 5 minutes; a run longer than 6 has died. */
export const AI_JOB_STUCK_AFTER_MS = 6 * 60_000;

/** How often a page asks whether its job is done. */
export const AI_JOB_POLL_MS = 4_000;

/** A finished job the starter has not seen stays on the ribbon this long. */
export const AI_JOB_RIBBON_WINDOW_MS = 24 * 60 * 60_000;

/** What a person sees of a job: the page's button and the ribbon. */
export type AiJobView = {
  id: string;
  kind: AiJobKind;
  resourceId: string;
  status: "queued" | "running" | "done" | "failed";
  /** "Running" covers queued too: the person sees one state until it settles. */
  open: boolean;
  startedByName: string;
  mine: boolean;
  createdAt: string;
  finishedAt: string | null;
  /** On the ribbon when it is done, or why it failed. */
  message: string;
  href: string;
  seen: boolean;
};

/** What a click on a background AI button gets back, at once. */
export type StartAiJobResult = { ok: true; job: AiJobView; reused: boolean } | { ok: false; error: string };

/** The ribbon hears of a job started on this tab without waiting for its next look. */
export const AI_JOB_STARTED_EVENT = "forge:ai-job-started";

const WHAT: Record<AiJobKind, string> = {
  opportunity_analysis: "The analysis",
  capability_matrix_build: "The capability matrix",
  opportunity_brief: "The pursuit brief",
  capability_suggest: "The suggested answers",
  solicitation_review: "The document review",
  solicitation_questions: "The questionnaire",
  charter_draft: "The charter draft",
  pipeline_brief: "The pipeline brief",
  proposal_outline: "The outline from Section L",
  proposal_scan: "The health check",
  proposal_mine: "The Brain mining",
  review_summary: "The round debrief",
  proposal_pdf: "Your PDF",
  proposal_docx: "Your Word document",
  proposal_crosswalk: "The compliance crosswalk",
  proposal_protest: "The protest check",
  proposal_winner: "The competitor analysis",
  proposal_lessons: "The lessons draft",
  proposal_preflight: "The compliance pre-flight",
  scout_run: "The scout search",
  inbound_email_read: "The bid email read",
  solicitation_read: "The document read",
  knowledge_extraction: "The Brain extraction",
  knowledge_embed: "The search index",
  knowledge_reclassify: "The reclassification",
  knowledge_embed_entries: "Embedding the entries",
  knowledge_embed_artifacts: "Embedding the files",
  knowledge_approve_all: "Approve all",
  company_model_build: "The company model draft",
  golden_eval: "The draft-quality eval",
  portal_read: "The portal sign-in",
  qa_suggest: "The Q&A suggestions",
};

/** The record a kind's job acts on: its `resourceId` is that record's id. */
export function aiJobResource(
  kind: AiJobKind,
): "opportunity" | "solicitation" | "organization" | "proposal" | "proposal_review" | "inbound_email" | "knowledge_artifact" | "organization_portal" {
  if (kind === "portal_read") return "organization_portal";
  if (kind === "pipeline_brief" || kind === "scout_run" || kind === "knowledge_reclassify" || kind === "knowledge_embed_entries" || kind === "knowledge_embed_artifacts" || kind === "company_model_build" || kind === "golden_eval") return "organization";
  if (kind === "knowledge_extraction" || kind === "knowledge_embed" || kind === "knowledge_approve_all") return "knowledge_artifact";
  if (kind === "inbound_email_read") return "inbound_email";
  if (kind.startsWith("proposal_")) return "proposal";
  if (kind === "review_summary") return "proposal_review";
  return kind === "solicitation_review" || kind === "solicitation_questions" || kind === "solicitation_read" || kind === "qa_suggest" ? "solicitation" : "opportunity";
}

export function aiJobWhat(kind: AiJobKind): string {
  return WHAT[kind];
}

/**
 * Where a kind's result is shown. A review's page sits under its
 * proposal: `parentId` is that proposal's id (kept on the job's payload).
 */
export function aiJobHref(kind: AiJobKind, resourceId: string, parentId?: string): string {
  switch (kind) {
    case "proposal_outline":
    case "proposal_scan":
    case "proposal_mine":
    case "proposal_pdf":
    case "proposal_docx":
    case "proposal_crosswalk":
      return `/proposals/${resourceId}`;
    case "proposal_protest":
    case "proposal_winner":
    case "proposal_lessons":
      return `/proposals/${resourceId}/outcome`;
    case "proposal_preflight":
      return `/proposals/${resourceId}/compliance`;
    case "scout_run":
      return "/pipeline/identify?tab=scout";
    case "inbound_email_read":
      return "/pipeline/identify?tab=scout&source=portals";
    case "review_summary":
      return parentId ? `/proposals/${parentId}/reviews/${resourceId}` : "/proposals";
    case "opportunity_analysis":
      return `/opportunities/${resourceId}/analysis`;
    case "opportunity_brief":
      return `/opportunities/${resourceId}`;
    case "solicitation_review":
    case "solicitation_questions":
    case "qa_suggest":
      return `/solicitations/${resourceId}`;
    case "solicitation_read":
      // Ready to review: Create's form, filled from what was read.
      return `/pipeline/review?from=${resourceId}&wait=0`;
    case "charter_draft":
      return `/opportunities/${resourceId}/plan`;
    case "pipeline_brief":
      return "/intelligence";
    case "knowledge_extraction":
    case "knowledge_embed":
    case "knowledge_approve_all":
      return `/knowledge-base/import/${resourceId}`;
    case "knowledge_reclassify":
    case "knowledge_embed_artifacts":
      return "/knowledge-base/import";
    case "knowledge_embed_entries":
      return "/knowledge-base";
    case "company_model_build":
      return "/settings/company-model";
    case "golden_eval":
      return "/settings/ai-engine";
    case "portal_read":
      return "/settings/portals";
    default:
      return `/opportunities/${resourceId}/capability`;
  }
}

/** The ribbon's and the inbox's words for a settled job. */
export function aiJobSettledText(input: {
  kind: AiJobKind;
  status: "done" | "failed";
  subject: string;
  message: string;
  error: string;
}): { subject: string; body: string } {
  const what = aiJobWhat(input.kind);
  const of = input.subject ? ` for “${input.subject}”` : "";
  if (input.status === "done") {
    return { subject: `${what}${of} is ready`, body: input.message || `${what} is ready.` };
  }
  return {
    subject: `${what}${of} didn't finish`,
    body: `${aiJobFailureReason(input.error)} Open it and try again.`,
  };
}

/** A job's stored error in words a person can act on; never a stack. */
export function aiJobFailureReason(error: string): string {
  if (!error || error.startsWith("Run died with its instance")) return "It stopped part way (the service restarted) and did not finish on its second try.";
  return error.length > 300 ? `${error.slice(0, 297)}…` : error;
}

/** The button's words while a job runs. */
export function aiJobRunningLabel(view: Pick<AiJobView, "mine" | "startedByName" | "createdAt">, now: Date = new Date()): string {
  const at = new Date(view.createdAt);
  const mins = Math.max(0, Math.round((now.getTime() - at.getTime()) / 60_000));
  const when = mins < 1 ? "just now" : `${mins} min ago`;
  return view.mine ? `Running in the background — started ${when}` : `Running — started by ${view.startedByName} ${when}`;
}

/** Suggest answers' outcome in one line (was the panel's notice). */
export function capabilitySuggestSummary(res: { suggested: number; fromMatrix: number; fromPrior: number; fromAi: number; complianceSuggested?: number; aiSkipped: string | null }): string {
  const compliance = res.complianceSuggested ? ` ${res.complianceSuggested} compliance answer${res.complianceSuggested === 1 ? "" : "s"} suggested by the same run.` : "";
  const parts = [
    res.fromMatrix > 0 ? `${res.fromMatrix} from the solicitation's matrix` : "",
    res.fromPrior > 0 ? `${res.fromPrior} from earlier capability matrices` : "",
    res.fromAi > 0 ? `${res.fromAi} from past performance and the knowledge base` : "",
  ].filter(Boolean);
  return res.suggested === 0
    ? `Nothing to suggest${res.aiSkipped ? ` (${res.aiSkipped})` : ""}; answer each capability yourself.${compliance}`
    : `${res.suggested} answer${res.suggested === 1 ? "" : "s"} suggested (${parts.join("; ")}). Confirm or change each one; none counts until you do.${compliance}`;
}

/** The capability matrix Build's outcome in one line (was the panel's notice). */
export function capabilityBuildSummary(res: {
  questions: number;
  complianceItems?: number;
  requirements: number;
  uncovered: number;
  carried: number;
  partnerCarried: number;
  partnerDropped: number;
  aiRequests: number;
  failedBatches: number;
  limit?: string;
}): string {
  return (
    [
      `${res.questions} required capabilities listed`,
      res.complianceItems ? `${res.complianceItems} compliance item${res.complianceItems === 1 ? "" : "s"} listed by the same run` : "",
      res.requirements > 0 ? `${res.requirements - res.uncovered} of ${res.requirements} requirements covered` : "read from the notice text (no solicitation is parsed)",
      res.carried > 0 ? `${res.carried} earlier answers kept` : "",
      res.partnerCarried > 0 ? `${res.partnerCarried} partner answers kept with their rows` : "",
      res.partnerDropped > 0 ? `${res.partnerDropped} partner answer${res.partnerDropped === 1 ? "" : "s"} dropped (${res.partnerDropped === 1 ? "its row is" : "their rows are"} no longer in the matrix)` : "",
      `${res.aiRequests} AI request${res.aiRequests === 1 ? "" : "s"} used`,
      res.failedBatches > 0 ? `${res.failedBatches} part${res.failedBatches === 1 ? "" : "s"} of the solicitation could not be read and ${res.failedBatches === 1 ? "was" : "were"} not charged: press Rebuild matrix to try again` : "",
      res.limit ? res.limit.replace(/\.$/, "") : "",
    ]
      .filter(Boolean)
      .join("; ") + "."
  );
}
