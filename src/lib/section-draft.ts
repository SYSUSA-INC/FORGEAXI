/**
 * BL-AI-STREAMING — shared section-draft preparation.
 *
 * The context a draft is written against (proposal, section, org past
 * performance, solicitation L/M, pattern intel, win themes) used to be
 * assembled inline in `generateSectionDraftAction`. The streaming route
 * needs the identical prompt, so the assembly lives here and both the
 * server action and `/api/ai/draft` call it. Behaviour is unchanged.
 *
 * Callers own the gates (feature flag, quota, auth) and the AI call;
 * this module only loads data and builds the prompt. Every query is
 * scoped by the caller-supplied organizationId.
 */
import "server-only";

import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  complianceItems,
  opportunities,
  organizations,
  proposalSections,
  proposals,
  type ProposalSectionKind,
} from "@/db/schema";
import { DRAFT_GENERAL_REQUIREMENTS } from "@/lib/ai-prompts";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import {
  buildSectionDraftPrompt,
  type SectionDraftMode,
  type SectionDraftSnapshot,
} from "@/lib/ai-prompts";
import { searchBrain } from "@/lib/brain-retrieval";
import { voiceGuidance } from "@/lib/customer-voice";
import { getCustomerVoice } from "@/lib/customer-voice-signals";
import {
  draftSourcesQuery,
  MAX_DRAFT_SOURCES,
  SOURCE_EXCERPT_CHARS,
  type DraftSource,
} from "@/lib/citations";
import { gatherPatternIntelForSection } from "@/lib/section-pattern-intel";
import { voiceGuidanceForSection } from "@/lib/voice";
import { goldenOf, screenPatternIntel } from "@/lib/golden-holdout";
import { getApprovedCompanyModel } from "@/lib/company-model-read";
import { lessonsForContext } from "@/lib/lessons-read";
import { log } from "@/lib/log";
import { listPastPerformance } from "@/lib/past-performance";
import { researchSourcesForDraft } from "@/lib/research-store";

export const DRAFT_MODES: readonly SectionDraftMode[] = [
  "draft",
  "improve",
  "tighten",
  "draft_alt",
] as const;

export function isDraftMode(v: unknown): v is SectionDraftMode {
  return typeof v === "string" && (DRAFT_MODES as readonly string[]).includes(v);
}

export function draftMaxTokens(mode: SectionDraftMode): number {
  return mode === "tighten" ? 1200 : 2200;
}

export function draftTemperature(mode: SectionDraftMode): number {
  return mode === "improve" ? 0.3 : 0.5;
}

export type PreparedSectionDraft =
  | {
      ok: true;
      prompt: ReturnType<typeof buildSectionDraftPrompt>;
      proposalId: string;
      sectionKind: ProposalSectionKind;
      maxTokens: number;
      temperature: number;
      /** BL-FB-GEN-CITE — sources offered to the model; empty unless `cite`. */
      sources: DraftSource[];
      /** True when the embedding provider was the stub (sources are not meaningful). */
      sourcesStubbed: boolean;
      /** BL-AIX Phase 1c — snippets dropped for copying a golden case's winning text. */
      holdoutDropped: number;
      /** BL-AIX Phase 1d — what the drafter was handed as fact; its figures need no citation. */
      knownText: string;
      /** BL-LESSONS-LOOP 4b — the lessons offered, in "[Lesson n]" order, so a citing draft records an application. */
      lessons: { id: string }[];
    }
  | { ok: false; error: string };

export async function prepareSectionDraft(input: {
  organizationId: string;
  sectionId: string;
  mode: SectionDraftMode;
  /** BL-FB-GEN-CITE — retrieve Brain sources and require inline citations. */
  cite?: boolean;
  /**
   * BL-AIP-2 — the section as it stands in the editor. When present it
   * replaces the saved body, so Improve / Tighten operate on unsaved
   * typing instead of the last Save.
   */
  currentBodyPlain?: string;
  /**
   * BL-FB-SCAN-TONE — what the author asked this pass to fix (click-to-fix
   * from the tone check). Reaches the prompt as `section.authorGuidance`.
   */
  hint?: string;
  /**
   * BL-AIX Phase 1c — a golden-eval case. Nothing derived from this
   * proposal reaches the drafter, and any remaining snippet that copies
   * the winning text is dropped (src/lib/golden-holdout.ts).
   */
  holdout?: { proposalId: string; goldenText: string };
  /** BL-NAV-LIFECYCLE 5b — who the research-source read audit names. */
  actorUserId?: string;
}): Promise<PreparedSectionDraft> {
  const { organizationId } = input;
  const authorGuidance = (input.hint ?? "").trim().slice(0, 2000);

  const [row] = await db
    .select({
      section: proposalSections,
      proposal: proposals,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
      naicsCode: opportunities.naicsCode,
      setAside: opportunities.setAside,
      incumbent: opportunities.incumbent,
      opportunityDescription: opportunities.description,
    })
    .from(proposalSections)
    .innerJoin(proposals, eq(proposals.id, proposalSections.proposalId))
    .innerJoin(
      opportunities,
      and(eq(opportunities.id, proposals.opportunityId), eq(opportunities.organizationId, proposals.organizationId)),
    )
    .where(
      and(
        eq(proposalSections.organizationId, organizationId),
        eq(proposalSections.id, input.sectionId),
        eq(proposals.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return { ok: false, error: "Section not found." };

  const [orgRow] = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  // BL-COMPANY-MODEL 1c — the approved company model, when one exists.
  const companyModel = await getApprovedCompanyModel(organizationId).catch((err) => {
    log.warn("[prepareSectionDraft]", "company model read failed", { error: err });
    return null;
  });
  // BL-LESSONS-LOOP 4b — confirmed lessons that bear on this section, by
  // section kind, agency and NAICS; a holdout (golden eval) sees none.
  const lessons = input.holdout
    ? []
    : await lessonsForContext(organizationId, { sectionKind: row.section.kind, agency: row.agency ?? "", naicsCode: row.naicsCode ?? "" }).catch((err) => {
        log.warn("[prepareSectionDraft]", "lessons read failed", { error: err });
        return [];
      });
  // BL-STAB-14b item 9a — the Knowledge base's past-performance entries
  // (the one list), newest 3, trimmed. Best-effort: a read failure drafts without.
  const pastPerformance = (
    await listPastPerformance(organizationId, { limit: 3 }).catch((err) => {
      log.warn("[prepareSectionDraft]", "past performance read failed", { error: err });
      return [];
    })
  ).map((p) => ({
    id: p.id,
    customer: p.customer || p.title,
    contract: p.contract,
    description: p.description.slice(0, 400),
  }));

  // BL-AIP-5 — requirements-first. The compliance-matrix rows mapped to
  // THIS section go to the drafter verbatim (they are its contract), and
  // the general list comes from every solicitation on the opportunity
  // rather than whichever row `.limit(1)` returned, capped at 60 with an
  // honest total. Best-effort: a load failure degrades to no block.
  let solicitationContext: SectionDraftSnapshot["solicitation"] | undefined;
  try {
    const [loaded, mappedRows] = await Promise.all([
      loadOpportunityRequirements({
        organizationId,
        opportunityId: row.proposal.opportunityId,
      }),
      db
        .select({
          number: complianceItems.number,
          requirementText: complianceItems.requirementText,
          category: complianceItems.category,
        })
        .from(complianceItems)
        .where(
          and(
            eq(complianceItems.organizationId, organizationId),
            eq(complianceItems.proposalSectionId, input.sectionId),
            eq(complianceItems.proposalId, row.proposal.id),
            // BL-AIX Phase 0 — a row the team marked not applicable is not a "MUST address".
            ne(complianceItems.status, "not_applicable"),
          ),
        )
        .orderBy(asc(complianceItems.ordering))
        .limit(DRAFT_GENERAL_REQUIREMENTS),
    ]);
    const mappedRequirements = mappedRows.map((m) => ({
      number: m.number,
      text: m.requirementText,
      category: m.category,
    }));
    if (
      loaded.sectionLSummary ||
      loaded.sectionMSummary ||
      loaded.requirements.length > 0 ||
      mappedRequirements.length > 0
    ) {
      solicitationContext = {
        sectionLSummary: loaded.sectionLSummary,
        sectionMSummary: loaded.sectionMSummary,
        requirements: loaded.requirements.slice(0, DRAFT_GENERAL_REQUIREMENTS),
        totalRequirements: loaded.requirements.length,
        mappedRequirements,
      };
    }
  } catch (err) {
    log.warn("[prepareSectionDraft]", "solicitation requirements load failed", {
      error: err,
    });
  }

  // Phase 14d — pattern intel. Best-effort; failures degrade to no
  // intel rather than blocking the draft.
  let patternIntel: SectionDraftSnapshot["patternIntel"];
  try {
    patternIntel = await gatherPatternIntelForSection({
      sectionId: input.sectionId,
      organizationId,
      proposalId: row.proposal.id,
      sectionTitle: row.section.title,
      sectionKind: row.section.kind,
      agency: row.agency ?? "",
      naicsCode: row.naicsCode ?? "",
      opportunityDescription: row.opportunityDescription ?? "",
      holdoutProposalId: input.holdout?.proposalId,
    });
  } catch (err) {
    log.warn("[prepareSectionDraft]", "pattern intel failed", { error: err });
    patternIntel = undefined;
  }
  let holdoutDropped = 0;
  if (input.holdout && patternIntel) {
    const screened = screenPatternIntel(patternIntel, goldenOf(input.holdout.goldenText));
    patternIntel = screened.intel;
    holdoutDropped = screened.dropped;
  }

  // BL-FB-GEN-VOICE — the team's house style and the section author's
  // own voice, when they have an enabled profile (Slice 2: house style
  // applies with or without an author). Best-effort; a failure degrades
  // to no block.
  let authorVoice: SectionDraftSnapshot["authorVoice"];
  try {
    const voice = await voiceGuidanceForSection({ organizationId, sectionId: input.sectionId });
    if (voice) authorVoice = { author: voice.author, guidance: voice.guidance };
  } catch (err) {
    log.warn("[prepareSectionDraft]", "author voice failed", { error: err });
  }

  // BL-FB-GEN-VOC — the customer's own phrases, when this section echoes
  // them. Best-effort; a failure degrades to no block.
  let customerVoice: SectionDraftSnapshot["customerVoice"];
  if (row.section.echoCustomerVoice) {
    try {
      const voice = await getCustomerVoice({ organizationId, proposalId: row.proposal.id });
      if (voice && voice.phrases.length > 0) {
        customerVoice = { agency: voice.agency, phrases: voiceGuidance(voice.phrases, 12) };
      }
    } catch (err) {
      log.warn("[prepareSectionDraft]", "customer voice failed", { error: err });
    }
  }

  // BL-AIP-2 — prefer the editor's live text over the saved body.
  const liveBody =
    typeof input.currentBodyPlain === "string" ? input.currentBodyPlain.trim() : undefined;

  const snapshot: SectionDraftSnapshot = {
    organizationName: orgRow?.name ?? "your organization",
    companyModel: companyModel
      ? {
          version: companyModel.version,
          summary: companyModel.body.summary,
          differentiators: companyModel.body.differentiators,
          capabilities: companyModel.body.capabilities.map((c) => `${c.name} (${c.strength})`),
        }
      : undefined,
    proposal: {
      title: row.proposal.title,
      agency: row.agency ?? "",
      solicitationNumber: row.solicitationNumber ?? "",
      naicsCode: row.naicsCode ?? "",
      setAside: row.setAside ?? "",
      incumbent: row.incumbent ?? "",
      opportunityDescription: (row.opportunityDescription ?? "").slice(0, 2000),
    },
    section: {
      title: row.section.title,
      kind: row.section.kind,
      pageLimit: row.section.pageLimit,
      // BL-AIP-5b — Section L's brief for this section, when bootstrapped.
      ...(row.section.instructions ? { instructions: row.section.instructions } : {}),
      ...(authorGuidance ? { authorGuidance } : {}),
      currentBodyPlain: (liveBody ?? row.section.content ?? "").slice(0, 4000),
      currentWordCount:
        liveBody !== undefined
          ? liveBody.split(/\s+/g).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
          : row.section.wordCount,
    },
    pastPerformance: pastPerformance.map(({ customer, contract, description }) => ({ customer, contract, description })),
    patternIntel,
    ...(lessons.length ? { lessons: lessons.map((l, i) => ({ n: i + 1, kind: l.kind, text: l.text, from: l.fromTitle })) } : {}),
    solicitation: solicitationContext,
    // BL-FB-GEN-THEMES — pass per-proposal win themes through so the
    // drafter weaves them into every section. Cap at 3 (the same cap
    // applied at write time) as a defence-in-depth.
    winThemes: (row.proposal.winThemes ?? []).slice(0, 3).map((t) => ({
      title: t.title ?? "",
      statement: t.statement ?? "",
    })),
    ...(customerVoice ? { customerVoice } : {}),
    ...(authorVoice ? { authorVoice } : {}),
  };

  // Improve / tighten require existing content to be useful.
  if (
    (input.mode === "improve" || input.mode === "tighten") &&
    !snapshot.section.currentBodyPlain.trim()
  ) {
    return {
      ok: false,
      error:
        input.mode === "improve"
          ? "Improve mode needs an existing draft. Use Draft to start from scratch."
          : "Tighten mode needs an existing draft. Use Draft to start from scratch.",
    };
  }

  // BL-FB-GEN-CITE — gather citable sources: Brain retrieval for this
  // section plus the org's past-performance entries the search missed. Best-effort: a
  // retrieval failure degrades to past-performance-only sources rather
  // than blocking the draft.
  let sources: DraftSource[] = [];
  let sourcesStubbed = false;
  if (input.cite) {
    const gathered = await gatherDraftSources({
      organizationId,
      sectionTitle: row.section.title,
      sectionKind: row.section.kind,
      agency: row.agency ?? "",
      naicsCode: row.naicsCode ?? "",
      opportunityDescription: row.opportunityDescription ?? "",
      currentBodyPlain: snapshot.section.currentBodyPlain,
      pastPerformance,
    });
    sources = gathered.sources;
    sourcesStubbed = gathered.stubbed;
    // BL-NAV-LIFECYCLE 5b — public sources the proposal's research step found,
    // numbered after the company's own and cited by URL. Never for a golden-eval holdout.
    if (!input.holdout) {
      const web = await researchSourcesForDraft({
        organizationId,
        proposalId: row.proposal.id,
        firstIndex: sources.length + 1,
        actor: { userId: input.actorUserId ?? null },
      }).catch((err) => {
        log.warn("[prepareSectionDraft]", "research sources read failed", { error: err });
        return [];
      });
      sources = [...sources, ...web];
    }
    snapshot.sources = sources.map((s) => ({
      index: s.index,
      kind: s.kind,
      label: s.label,
      excerpt: s.excerpt,
      outcomeLabel: s.outcomeLabel,
    }));
  }

  return {
    ok: true,
    prompt: buildSectionDraftPrompt(input.mode, snapshot),
    lessons: lessons.map((l) => ({ id: l.id })),
    proposalId: row.proposal.id,
    sectionKind: row.section.kind,
    maxTokens: draftMaxTokens(input.mode),
    temperature: draftTemperature(input.mode),
    sources,
    sourcesStubbed,
    holdoutDropped,
    knownText: knownFactsText(snapshot),
  };
}

/**
 * BL-AIX Phase 1d — the snapshot's facts as plain text (not JSON, whose
 * escapes glue words to numbers): the proposal setup, the section and its
 * own text, the solicitation context, win themes and the customer's words.
 */
function knownFactsText(s: SectionDraftSnapshot): string {
  const sol = s.solicitation;
  return [
    s.organizationName,
    ...Object.values(s.proposal),
    s.section.title,
    s.section.pageLimit === null ? "" : `${s.section.pageLimit} pages`,
    s.section.instructions ?? "",
    s.section.currentBodyPlain,
    sol?.sectionLSummary ?? "",
    sol?.sectionMSummary ?? "",
    ...(sol?.requirements ?? []).map((r) => `${r.ref} ${r.text}`),
    ...(sol?.mappedRequirements ?? []).map((r) => `${r.number} ${r.text}`),
    ...(s.winThemes ?? []).map((t) => `${t.title} ${t.statement}`),
    ...(s.customerVoice?.phrases ?? []).map((p) => p.phrase),
  ].join("\n");
}

/**
 * BL-FB-GEN-CITE — build the numbered source list for citation mode.
 * Brain hits come first (ranked by similarity with the outcome boost),
 * then the past-performance entries the search did not already find, capped at MAX_DRAFT_SOURCES.
 */
export async function gatherDraftSources(input: {
  organizationId: string;
  sectionTitle: string;
  sectionKind: string;
  agency: string;
  naicsCode: string;
  opportunityDescription: string;
  currentBodyPlain: string;
  /** Past-performance knowledge entries; one the search already found is not added again. */
  pastPerformance: { id: string; customer: string; contract: string; description: string }[];
}): Promise<{ sources: DraftSource[]; stubbed: boolean }> {
  const query = draftSourcesQuery(input);

  const sources: DraftSource[] = [];
  let stubbed = false;

  try {
    const res = await searchBrain({
      organizationId: input.organizationId,
      query,
      take: MAX_DRAFT_SOURCES,
    });
    if (res.ok) {
      stubbed = res.stubbed;
      for (const hit of res.hits) {
        if (sources.length >= MAX_DRAFT_SOURCES) break;
        const excerpt = hit.content.replace(/\s+/g, " ").trim().slice(0, SOURCE_EXCERPT_CHARS);
        if (!excerpt) continue;
        sources.push({
          index: sources.length + 1,
          kind: hit.source,
          label:
            hit.source === "corpus"
              ? `${hit.artifactKind ?? "artifact"} · ${hit.title}`
              : `${(hit.entryKind ?? "entry").replace(/_/g, " ")} · ${hit.title}`,
          excerpt,
          outcomeLabel: hit.outcomeLabel,
          href:
            hit.source === "corpus" && hit.artifactId
              ? `/knowledge-base/import/${hit.artifactId}`
              : hit.source === "entry"
                ? `/knowledge-base/${hit.id}`
                : undefined,
        });
      }
    } else {
      log.warn("[gatherDraftSources]", "brain search declined", { error: res.error });
    }
  } catch (err) {
    log.warn("[gatherDraftSources]", "brain search failed", { error: err });
  }

  const found = new Set(sources.filter((x) => x.kind === "entry").map((x) => x.href));
  for (const pp of input.pastPerformance) {
    if (sources.length >= MAX_DRAFT_SOURCES) break;
    const href = `/knowledge-base/${pp.id}`;
    if (found.has(href)) continue;
    const excerpt = [pp.customer, pp.contract, pp.description]
      .filter(Boolean)
      .join(" — ")
      .slice(0, SOURCE_EXCERPT_CHARS);
    if (!excerpt) continue;
    sources.push({
      index: sources.length + 1,
      kind: "past_performance",
      label: `past performance · ${pp.customer || pp.contract || "org record"}`,
      excerpt,
      href,
    });
  }

  return { sources, stubbed };
}

/**
 * BL-11 — capture the draft signal for the self-improvement loop. Only
 * for "draft" and "draft_alt" (improve / tighten edit existing content
 * so the overlap metric is meaningless). Best-effort: never throws,
 * returns the signal id when one was written.
 */
export async function captureDraftSignal(input: {
  organizationId: string;
  proposalId: string;
  sectionId: string;
  createdByUserId: string;
  mode: SectionDraftMode;
  sectionKind: ProposalSectionKind;
  draftText: string;
  stubbed: boolean;
  abPairId?: string;
  abVariant?: "a" | "b";
}): Promise<string | undefined> {
  if (input.mode !== "draft" && input.mode !== "draft_alt") return undefined;
  try {
    const { recordDraftSignal } = await import("@/lib/draft-signal");
    return await recordDraftSignal(input);
  } catch (err) {
    log.warn("[captureDraftSignal]", "draft signal capture failed", { error: err });
    return undefined;
  }
}
