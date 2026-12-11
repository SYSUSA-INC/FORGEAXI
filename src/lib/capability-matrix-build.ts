import "server-only";

import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { knowledgeEntries, opportunities, opportunityCapabilityMatrices, opportunityComplianceMatrices, opportunityPartners, solicitationCapabilityMatrices, solicitationReviews, solicitations } from "@/db/schema";
import { completeStructuredForTenant } from "@/lib/ai";
import { recordAudit } from "@/lib/audit-log";
import { buildCapabilityQuestionsPrompt } from "@/lib/capability-matrix-prompt";
import { buildQuestionSet, keepAddedRows, CAPABILITY_BATCH_SIZE, CAPABILITY_DESCRIPTION_MIN, capabilityBatches, carryOverAnswers, parseVersionOf, uncoveredRequirements } from "@/lib/capability-matrix-types";
import { acceptAiSuggestions, aiSuggestionSchema, CAPABILITY_SUGGESTION_KNOWLEDGE_LIMIT, mergeSuggestions, suggestFromMatrixCells, suggestFromPriorAnswers, type AllowedSource, type MatrixRequirement } from "@/lib/capability-suggestions";
import { buildCapabilitySuggestionsPrompt } from "@/lib/capability-suggestions-prompt";
import { modelCapabilityRef } from "@/lib/company-model";
import { acceptComplianceSuggestions, alreadyListedCompliance, buildComplianceItems, carryOverCompliance, draftedBuildSchema, keepAddedItems, suggestFromPriorCompliance, type ComplianceSuggestion, type DraftedBuild } from "@/lib/compliance-matrix-types";
import { getApprovedCompanyModel } from "@/lib/company-model-read";
import { log } from "@/lib/log";
import { selectKnowledgeForMatrix } from "@/lib/matrix-knowledge";
import { listPastPerformance, pastPerformanceLabel } from "@/lib/past-performance";
import { enforceRateLimit } from "@/lib/rate-limit";
import { mergeLmStructures } from "@/lib/solicitation-lm";
import { loadOpportunityRequirements } from "@/lib/solicitation-requirements";
import { enforceQuota, ensureFeature, FeatureGateError, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

/**
 * BL-COMPLIANCE-OPP — one Build fills two matrices (owner, 2026-12-02:
 * "AI runs once and populates both"): each request returns the
 * capability rows and the compliance items from the same requirements,
 * and the one suggestions request covers both. No request is added.
 *
 * BL-CAP-MATRIX phases A and C, moved out of the actions for
 * BL-NEXT-ACTION 5c so the nightly prepare step can build the
 * questionnaire and suggest its answers without a session. Callers own
 * auth and revalidation; `actor.userId` is null when FORGE ran it.
 */
type Actor = { userId: string | null; email?: string | null };

/** AI calls a Build runs at once. */
const BUILD_CONCURRENCY = 3;

export async function loadOwnedOpportunity(opportunityId: string, organizationId: string) {
  const [opp] = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      agency: opportunities.agency,
      naicsCode: opportunities.naicsCode,
      setAside: opportunities.setAside,
      placeOfPerformance: opportunities.placeOfPerformance,
      incumbent: opportunities.incumbent,
      description: opportunities.description,
    })
    .from(opportunities)
    .where(and(eq(opportunities.id, opportunityId), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  return opp ?? null;
}

export async function loadCapabilityMatrix(opportunityId: string, organizationId: string) {
  const [row] = await db
    .select()
    .from(opportunityCapabilityMatrices)
    .where(and(eq(opportunityCapabilityMatrices.opportunityId, opportunityId), eq(opportunityCapabilityMatrices.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function loadComplianceMatrix(opportunityId: string, organizationId: string) {
  const [row] = await db
    .select()
    .from(opportunityComplianceMatrices)
    .where(and(eq(opportunityComplianceMatrices.opportunityId, opportunityId), eq(opportunityComplianceMatrices.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

/** Section L as it was structured when the opportunity's solicitations were analysed (newest first); no AI. */
async function loadSectionL(opportunityId: string, organizationId: string) {
  const rows = await db
    .select({ lmStructure: solicitations.lmStructure })
    .from(solicitations)
    .where(and(eq(solicitations.opportunityId, opportunityId), eq(solicitations.organizationId, organizationId)))
    .orderBy(desc(solicitations.createdAt));
  return mergeLmStructures(rows.map((r) => r.lmStructure)).sectionL ?? null;
}

const loadOwned = loadOwnedOpportunity;
const loadMatrix = loadCapabilityMatrix;

export async function buildCapabilityQuestions(input: {
  organizationId: string;
  opportunityId: string;
  actor: Actor;
}): Promise<{ ok: true; questions: number; complianceItems: number; complianceCarried: number; carried: number; partnerCarried: number; partnerDropped: number; requirements: number; uncovered: number; aiRequests: number; failedBatches: number; limit?: string } | { ok: false; error: string }> {
  const { organizationId, actor } = input;
  const opp = await loadOwned(input.opportunityId, organizationId);
  if (!opp) return { ok: false, error: "Opportunity not found." };

  const reqs = await loadOpportunityRequirements({ organizationId, opportunityId: opp.id });
  // BL-STAB-13c — from whatever the opportunity has: its parsed requirements, else the notice text.
  if (reqs.requirements.length === 0 && opp.description.trim().length < CAPABILITY_DESCRIPTION_MIN) {
    return { ok: false, error: "There is nothing to read yet: no solicitation on this opportunity has been parsed and the notice has no description. Add the solicitation's files and parse them, then build. No AI request was used." };
  }
  // One AI request per batch of requirements; the page states the number before the click.
  const batches = reqs.requirements.length > 0 ? capabilityBatches(reqs.requirements) : [[]];
  const cost = batches.length;

  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth", cost);
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      return { ok: false, error: err instanceof QuotaExceededError && cost > 1 ? `${err.message} This build needs ${cost} AI requests (one per ${CAPABILITY_BATCH_SIZE} requirements).` : err.message };
    }
    throw err;
  }

  const limit = await enforceRateLimit({
    key: `capability-questions:${organizationId}`,
    limit: 10,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    await refundQuota(organizationId, "aiRequestsPerMonth", cost);
    return {
      ok: false,
      error: `Capability matrix build limit reached (10/hour). Retry in ${Math.ceil(limit.retryAfter / 60)} min.`,
    };
  }

  // BL-COMPLIANCE-OPP — the items the matrix has without AI are shown to the model so it does not repeat them.
  const sectionL = await loadSectionL(opp.id, organizationId);
  const complianceListed = alreadyListedCompliance({ sectionL, setAside: opp.setAside });

  type Batch = { rows: DraftedBuild } | { failed: "stubbed" | "truncated" | "unreadable" } | { failed: "limit"; message: string };
  const runBatch = async (index: number): Promise<Batch> => {
    const prompt = buildCapabilityQuestionsPrompt({
      opportunity: opp,
      requirements: batches[index]!,
      batch: { index, count: batches.length, total: reqs.requirements.length },
      offset: batches.slice(0, index).reduce((n, b) => n + b.length, 0),
      sectionLSummary: reqs.sectionLSummary,
      sectionMSummary: reqs.sectionMSummary,
      complianceListed,
    });
    let last: Batch = { failed: "unreadable" };
    // A batch that fails is asked once more before it is given up.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await completeStructuredForTenant({
        organizationId,
        feature: "capability_questions",
        schema: draftedBuildSchema,
        toolName: "record_capability_questions",
        toolDescription: "Record the required capabilities and the compliance items, each with the numbers of the requirements it covers.",
        system: prompt.system,
        messages: prompt.messages,
        maxTokens: 6000,
        temperature: 0.2,
        cacheSystem: true,
      });
      if (res.stubbed) return { failed: "stubbed" };
      // A part with neither list filled is an answer that did not do the work: ask again.
      const rows = res.data ? { questions: res.data.questions ?? [], compliance: res.data.compliance ?? [] } : null;
      if (rows && rows.questions.length + rows.compliance.length > 0) return { rows };
      log.warn("[buildCapabilityQuestions]", "structured parse failed", {
        parseError: res.parseError,
        viaTool: res.viaTool,
        truncated: !!res.truncated,
        batch: index + 1,
        batches: batches.length,
        attempt: attempt + 1,
        requirements: batches[index]!.length,
      });
      last = { failed: res.truncated ? "truncated" : "unreadable" };
    }
    return last;
  };

  // Three at a time: a 200-requirement solicitation is five calls, and one after another would outlast the page.
  const results: Batch[] = new Array(batches.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(BUILD_CONCURRENCY, batches.length) }, async () => {
      while (next < batches.length) {
        const i = next++;
        try {
          results[i] = await runBatch(i);
        } catch (err) {
          // BL-AI-COST part 2b — a monthly limit at the gateway is said as such, not as an unreadable answer.
          if (err instanceof QuotaExceededError) {
            results[i] = { failed: "limit", message: err.message };
            continue;
          }
          log.warn("[buildCapabilityQuestions]", "batch threw", { batch: i + 1, error: err instanceof Error ? err.message : String(err) });
          results[i] = { failed: "unreadable" };
        }
      }
    }),
  );

  const failed = results.filter((r): r is Extract<Batch, { failed: string }> => "failed" in r);
  if (failed.length > 0) await refundQuota(organizationId, "aiRequestsPerMonth", failed.length);
  const drafted = results.flatMap((r) => ("rows" in r ? r.rows.questions : []));
  const draftedCompliance = results.flatMap((r) => ("rows" in r ? r.rows.compliance : []));
  const limitHit = failed.find((f): f is Extract<Batch, { failed: "limit" }> => f.failed === "limit")?.message;
  if (failed.length === results.length) {
    if (limitHit) return { ok: false, error: limitHit };
    if (failed.some((f) => f.failed === "stubbed")) return { ok: false, error: "AI provider is in stub mode — configure a provider to build the capability matrix." };
    // BL-STAB-13 — say which of the two it was; "try again" does not help when the answer ran out of room.
    return {
      ok: false,
      error: failed.some((f) => f.failed === "truncated")
        ? "The AI's answer was cut off before it finished, so nothing was saved and no AI request was used. This has been logged; trying again is unlikely to help until it is fixed."
        : "The AI's answer could not be read, so nothing was saved and no AI request was used. Try once more; if it happens again it has been logged for support.",
    };
  }

  const extracted = buildQuestionSet(drafted, reqs.requirements);
  // Every requirement lands once: on a capability row or on a compliance item, and the check counts both.
  const extractedItems = buildComplianceItems({ drafted: draftedCompliance, requirements: reqs.requirements, sectionL, setAside: opp.setAside, questions: extracted });
  const uncovered = uncoveredRequirements(reqs.requirements, [...extracted, ...extractedItems]).length;
  const parseVersion = parseVersionOf(reqs);
  const previous = await loadMatrix(opp.id, organizationId);
  // BL-STAB-13h — rows a person added by hand are not the AI's to drop.
  const questions = previous ? keepAddedRows(previous.questions, extracted) : extracted;
  const answers = previous ? carryOverAnswers(previous.questions, previous.answers, questions) : {};
  const rowComments = previous ? carryOverAnswers(previous.questions, previous.rowComments ?? {}, questions) : {};
  const now = new Date();

  await db
    .insert(opportunityCapabilityMatrices)
    .values({
      organizationId,
      opportunityId: opp.id,
      parseVersion,
      questions,
      answers,
      rowComments,
      builtByUserId: actor.userId,
      builtAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: opportunityCapabilityMatrices.opportunityId,
      set: { parseVersion, questions, answers, rowComments, suggestions: {}, builtByUserId: actor.userId, builtAt: now, updatedAt: now },
      // BL-TENANT-AUDIT 2026-12 part 2b (L-5): never overwrite another organization's row.
      setWhere: eq(opportunityCapabilityMatrices.organizationId, organizationId),
    });

  // BL-COMPLIANCE-OPP — the compliance matrix of the same Build. A rebuild keeps what was
  // recorded on a row that is still there: its answer, its red-review answer and its comment.
  const previousCompliance = await loadComplianceMatrix(opp.id, organizationId);
  const items = previousCompliance ? keepAddedItems(previousCompliance.items, extractedItems) : extractedItems;
  const complianceAnswers = previousCompliance ? carryOverCompliance(previousCompliance.items, previousCompliance.answers, items) : {};
  const finalAnswers = previousCompliance ? carryOverCompliance(previousCompliance.items, previousCompliance.finalAnswers, items) : {};
  const complianceComments = previousCompliance ? carryOverCompliance(previousCompliance.items, previousCompliance.rowComments, items) : {};
  const compliance = { parseVersion, items, answers: complianceAnswers, finalAnswers, rowComments: complianceComments, builtByUserId: actor.userId, builtAt: now, updatedAt: now };
  await db
    .insert(opportunityComplianceMatrices)
    .values({ organizationId, opportunityId: opp.id, ...compliance })
    .onConflictDoUpdate({
      target: opportunityComplianceMatrices.opportunityId,
      set: { ...compliance, suggestions: {} },
      // Never overwrite another organization's row.
      setWhere: eq(opportunityComplianceMatrices.organizationId, organizationId),
    });

  // BL-STAB-13d — a rebuild re-numbers the rows, and each partner's
  // answers are kept by row id: move them with their rows (the rule our
  // own answers follow), so none is read against a different capability.
  let partnerCarried = 0;
  let partnerDropped = 0;
  if (previous) {
    const sheets = await db
      .select({ id: opportunityPartners.id, answers: opportunityPartners.partnerAnswers, enteredBy: opportunityPartners.answersEnteredBy })
      .from(opportunityPartners)
      .where(and(eq(opportunityPartners.organizationId, organizationId), eq(opportunityPartners.opportunityId, opp.id)));
    for (const s of sheets) {
      const before = Object.keys(s.answers ?? {}).length;
      if (before === 0) continue;
      const kept = carryOverAnswers(previous.questions, s.answers ?? {}, questions);
      partnerCarried += Object.keys(kept).length;
      partnerDropped += before - Object.keys(kept).length;
      await db
        .update(opportunityPartners)
        .set({ partnerAnswers: kept, answersEnteredBy: carryOverAnswers(previous.questions, s.enteredBy ?? {}, questions) })
        .where(and(eq(opportunityPartners.id, s.id), eq(opportunityPartners.organizationId, organizationId)));
    }
  }

  await recordAudit({
    organizationId,
    actor,
    action: "opportunity.capability_questions.build",
    resourceType: "opportunity",
    resourceId: opp.id,
    metadata: {
      questions: questions.length,
      carried: Object.keys(answers).length,
      complianceItems: items.length,
      complianceCarried: Object.keys(complianceAnswers).length,
      partnerCarried,
      partnerDropped,
      requirements: reqs.requirements.length,
      uncovered,
      aiRequests: cost - failed.length,
      failedBatches: failed.length,
      fromDescription: reqs.requirements.length === 0,
      rebuild: !!previous,
      actorKind: actor.userId ? "user" : "forge",
    },
  });
  return { ok: true, questions: questions.length, complianceItems: items.length, complianceCarried: Object.keys(complianceAnswers).length, carried: Object.keys(answers).length, partnerCarried, partnerDropped, requirements: reqs.requirements.length, uncovered, aiRequests: cost - failed.length, failedBatches: failed.length, ...(limitHit ? { limit: limitHit } : {}) };
}

export async function suggestCapabilityAnswers(input: {
  organizationId: string;
  opportunityId: string;
  actor: Actor;
}): Promise<
  | { ok: true; suggested: number; fromMatrix: number; fromPrior: number; fromAi: number; complianceSuggested: number; aiSkipped: string | null }
  | { ok: false; error: string }
> {
  const { organizationId, actor } = input;
  const opp = await loadOwned(input.opportunityId, organizationId);
  if (!opp) return { ok: false, error: "Opportunity not found." };
  const row = await loadMatrix(opp.id, organizationId);
  if (!row) return { ok: false, error: "Build the capability matrix first." };
  const open = row.questions.filter((q) => !row.answers[q.id]);
  // BL-COMPLIANCE-OPP — the compliance items with no answer ride in the same request.
  const complianceRow = await loadComplianceMatrix(opp.id, organizationId);
  const openItems = (complianceRow?.items ?? []).filter((i) => !complianceRow!.answers[i.id]);
  if (open.length === 0 && openItems.length === 0) return { ok: false, error: "Every capability is answered; nothing to suggest." };

  const limit = await enforceRateLimit({
    key: `capability-suggestions:${organizationId}`,
    limit: 10,
    windowSeconds: 3600,
  });
  if (!limit.ok) {
    return { ok: false, error: `Suggestion limit reached (10/hour). Retry in ${Math.ceil(limit.retryAfter / 60)} min.` };
  }
  const now = new Date().toISOString();

  // 1. The solicitation's AI-scored matrix (BL-STAB-9b), one cell per
  //    review requirement; the review's sectionRef is the parsed ref the
  //    questions cite when the review was built on the parse.
  const scored = await db
    .select({ cells: solicitationCapabilityMatrices.cells, result: solicitationReviews.result })
    .from(solicitationCapabilityMatrices)
    .innerJoin(solicitations, eq(solicitations.id, solicitationCapabilityMatrices.solicitationId))
    .innerJoin(
      solicitationReviews,
      and(eq(solicitationReviews.id, solicitationCapabilityMatrices.solicitationReviewId), eq(solicitationReviews.organizationId, solicitationCapabilityMatrices.organizationId)),
    )
    .where(
      and(
        eq(solicitationCapabilityMatrices.organizationId, organizationId),
        eq(solicitations.organizationId, organizationId),
        eq(solicitations.opportunityId, opp.id),
      ),
    );
  const cells = scored.flatMap((s) => s.cells);
  const requirements: MatrixRequirement[] = scored.flatMap((s) =>
    (s.result.requirements ?? []).map((r) => ({ id: r.id, sectionRef: r.sectionRef })),
  );
  const citedIds = cells
    .map((c) => (c.capabilityRef.startsWith("knowledge:") ? c.capabilityRef.slice("knowledge:".length) : ""))
    .filter(Boolean);
  const knowledgeTitles = new Map<string, string>();
  if (citedIds.length > 0) {
    const titled = await db
      .select({ id: knowledgeEntries.id, title: knowledgeEntries.title })
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.organizationId, organizationId), inArray(knowledgeEntries.id, citedIds)));
    for (const t of titled) knowledgeTitles.set(t.id, t.title);
  }
  const fromMatrix = suggestFromMatrixCells({ questions: open, requirements, cells, knowledgeTitles, now });

  // 2. Standing answers given on this organisation's earlier questionnaires.
  const priorRows = await db
    .select({ opportunityId: opportunityCapabilityMatrices.opportunityId, title: opportunities.title, answers: opportunityCapabilityMatrices.answers })
    .from(opportunityCapabilityMatrices)
    .innerJoin(opportunities, eq(opportunities.id, opportunityCapabilityMatrices.opportunityId))
    .where(
      and(
        eq(opportunityCapabilityMatrices.organizationId, organizationId),
        eq(opportunities.organizationId, organizationId),
        ne(opportunityCapabilityMatrices.opportunityId, opp.id),
      ),
    )
    .orderBy(desc(opportunityCapabilityMatrices.updatedAt))
    .limit(25);
  const fromPrior = suggestFromPriorAnswers({ questions: open, prior: priorRows, now });

  let compliancePrior: Record<string, ComplianceSuggestion> = {};
  if (openItems.length > 0) {
    const priorCompliance = await db
      .select({ opportunityId: opportunityComplianceMatrices.opportunityId, title: opportunities.title, answers: opportunityComplianceMatrices.answers })
      .from(opportunityComplianceMatrices)
      .innerJoin(opportunities, eq(opportunities.id, opportunityComplianceMatrices.opportunityId))
      .where(and(eq(opportunityComplianceMatrices.organizationId, organizationId), eq(opportunities.organizationId, organizationId), ne(opportunityComplianceMatrices.opportunityId, opp.id)))
      .orderBy(desc(opportunityComplianceMatrices.updatedAt))
      .limit(25);
    compliancePrior = suggestFromPriorCompliance({ items: openItems, prior: priorCompliance, now });
  }
  const itemsLeft = openItems.filter((i) => !compliancePrior[i.id]);
  let complianceAi: Record<string, ComplianceSuggestion> = {};

  // 3. One AI call over past performance and the knowledge base for the rest, of both matrices.
  const left = open.filter((q) => !fromMatrix[q.id] && !fromPrior[q.id]);
  let fromAi: Record<string, (typeof fromMatrix)[string]> = {};
  let aiSkipped: string | null = null;
  if (left.length > 0 || itemsLeft.length > 0) {
    // BL-STAB-14b item 9a — past performance is the Knowledge base's entries of
    // that kind, cited as pp:<ref> (a copied Settings record keeps its old id);
    // they are left out of the knowledge list so none is cited twice.
    const pastPerformance = (await listPastPerformance(organizationId, { limit: 60 })).map((p) => ({
      id: p.ref,
      customer: p.customer || p.title,
      contract: p.contract,
      value: p.value,
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      description: p.description,
      label: pastPerformanceLabel(p),
    }));
    const selected = await selectKnowledgeForMatrix({
      organizationId,
      query: [`Opportunity: ${opp.title}`, ...left.map((q) => q.text), ...itemsLeft.map((i) => i.text)].join("\n"),
      limit: CAPABILITY_SUGGESTION_KNOWLEDGE_LIMIT,
    });
    const knowledge = { ...selected, entries: selected.entries.filter((e) => e.kind !== "past_performance") };
    // BL-COMPANY-MODEL 1c — the approved model's capabilities are evidence too.
    const model = await getApprovedCompanyModel(organizationId);
    const companyCapabilities = (model?.body.capabilities ?? []).map((c) => ({ ref: modelCapabilityRef(c.name), name: c.name, description: c.description, strength: c.strength }));
    if (pastPerformance.length === 0 && knowledge.entries.length === 0 && companyCapabilities.length === 0) {
      aiSkipped = "no past performance, knowledge entries or approved company model on file";
    } else {
      try {
        await ensureFeature(organizationId, "aiAutoDraft");
        await enforceQuota(organizationId, "aiRequestsPerMonth");
      } catch (err) {
        if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return { ok: false, error: err.message };
        throw err;
      }
      const prompt = buildCapabilitySuggestionsPrompt({
        opportunity: opp,
        questions: left,
        complianceItems: itemsLeft,
        pastPerformance: pastPerformance.map(({ label: _label, ...p }) => p),
        knowledgeEntries: knowledge.entries,
        companyCapabilities,
      });
      // BL-AI-COST part 2 — a monthly limit refuses at the gateway: give the
      // request back and say why, keeping the suggestions that need no AI.
      const res = await completeStructuredForTenant({
        organizationId,
        feature: "capability_suggestions",
        schema: aiSuggestionSchema,
        toolName: "record_capability_suggestions",
        toolDescription: "Record a suggested answer, with its evidence and sources, for each required capability and each compliance item the evidence supports.",
        system: prompt.system,
        messages: prompt.messages,
        maxTokens: 3000,
        temperature: 0.2,
        cacheSystem: true,
      }).catch(async (err: unknown) => {
        if (!(err instanceof QuotaExceededError)) throw err;
        await refundQuota(organizationId, "aiRequestsPerMonth");
        aiSkipped = err.message;
        return null;
      });
      if (!res) {
        // Refused by a monthly limit; aiSkipped says which.
      } else if (res.stubbed) {
        await refundQuota(organizationId, "aiRequestsPerMonth");
        aiSkipped = "AI provider is in stub mode";
      } else if (!res.data) {
        await refundQuota(organizationId, "aiRequestsPerMonth");
        log.warn("[suggestCapabilityAnswers]", "structured parse failed", { parseError: res.parseError, viaTool: res.viaTool });
        aiSkipped = "AI returned an unexpected format";
      } else {
        const allowed = new Map<string, AllowedSource>();
        for (const p of pastPerformance) allowed.set(`pp:${p.id}`, { kind: "past_performance", label: p.label });
        for (const e of knowledge.entries) allowed.set(`knowledge:${e.id}`, { kind: "knowledge", label: e.title });
        for (const c of companyCapabilities) allowed.set(`model:${c.ref}`, { kind: "model", label: `Company model: ${c.name}` });
        fromAi = acceptAiSuggestions({ parsed: res.data, questions: left, allowed, now });
        complianceAi = acceptComplianceSuggestions({ parsed: res.data.compliance ?? [], items: itemsLeft, allowed, now });
      }
    }
  }

  const suggestions = mergeSuggestions(row.questions, row.answers, [fromMatrix, fromPrior, fromAi]);
  await db
    .update(opportunityCapabilityMatrices)
    .set({ suggestions, updatedAt: new Date() })
    .where(and(eq(opportunityCapabilityMatrices.id, row.id), eq(opportunityCapabilityMatrices.organizationId, organizationId)));

  const complianceSuggestions = { ...complianceAi, ...compliancePrior };
  if (complianceRow) {
    await db
      .update(opportunityComplianceMatrices)
      .set({ suggestions: complianceSuggestions, updatedAt: new Date() })
      .where(and(eq(opportunityComplianceMatrices.id, complianceRow.id), eq(opportunityComplianceMatrices.organizationId, organizationId)));
  }

  const counts = {
    suggested: Object.keys(suggestions).length,
    complianceSuggested: Object.keys(complianceSuggestions).length,
    fromMatrix: Object.keys(fromMatrix).length,
    fromPrior: Object.keys(fromPrior).filter((id) => !fromMatrix[id]).length,
    fromAi: Object.keys(fromAi).length,
  };
  await recordAudit({
    organizationId,
    actor,
    action: "opportunity.capability_questions.suggest",
    resourceType: "opportunity",
    resourceId: opp.id,
    metadata: { ...counts, open: open.length, complianceOpen: openItems.length, aiSkipped, actorKind: actor.userId ? "user" : "forge" },
  });
  return { ok: true, ...counts, aiSkipped };
}
