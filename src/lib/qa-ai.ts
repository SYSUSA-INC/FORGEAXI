import "server-only";

/**
 * BL-STAB-5b — the AI on contracting officer Q&A (pure parts in
 * `qa-ai-logic.ts`):
 *
 *  - `readQaWithAi` reads the pairs out of a Q&A file whose layout the
 *    rules could not read. Called from the background read of a Q&A
 *    companion document only (never from a button), one AI request.
 *  - `suggestQaChanges` writes, for each answer of a solicitation not
 *    given one yet, what the response should change because of it. Run
 *    by the `qa_suggest` job the Q&A panel's "Suggest changes" starts,
 *    one AI request per run (up to 60 answers).
 *
 * Each request counts against the company's monthly AI requests and is
 * refunded when no answer is kept. Every query is scoped by organization.
 */
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { solicitationQa, solicitations, type BackgroundJob } from "@/db/schema";
import { completeStructuredForTenant, runAsAiUser } from "@/lib/ai";
import { asJobError, jobActor } from "@/lib/ai-jobs";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { recordAudit } from "@/lib/audit-log";
import { JobPermanentError } from "@/lib/jobs";
import { log } from "@/lib/log";
import {
  buildQaReadPrompt,
  buildQaSuggestPrompt,
  QA_SUGGEST_MAX_PAIRS,
  qaReadSchema,
  qaSuggestSchema,
  validateQaRead,
  validateQaSuggest,
} from "@/lib/qa-ai-logic";
import { activeRequirements, type ReviewedRequirement } from "@/lib/requirement-review";
import { normalizeRef, type QaPair } from "@/lib/solicitation-qa-logic";
import { enforceQuota, ensureFeature, FeatureGateError, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

type Actor = { userId: string | null; email?: string | null };

/** Charge one AI request; the refusal's words, or null when it may go ahead. */
async function charge(organizationId: string): Promise<string | null> {
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
    return null;
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) return err.message;
    throw err;
  }
}

export type QaReadResult = { ok: true; pairs: QaPair[]; dropped: number } | { ok: false; error: string };

export async function readQaWithAi(input: { organizationId: string; fileName: string; text: string }): Promise<QaReadResult> {
  const { organizationId } = input;
  if (!input.text.trim()) return { ok: false, error: "The file has no text to read (a scanned file)." };
  const refused = await charge(organizationId);
  if (refused) return { ok: false, error: refused };
  const fail = async (error: string): Promise<QaReadResult> => {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return { ok: false, error };
  };
  try {
    const prompt = buildQaReadPrompt({ fileName: input.fileName, text: input.text });
    const res = await completeStructuredForTenant({
      organizationId,
      feature: "qa_read",
      schema: qaReadSchema,
      toolName: "record_questions_and_answers",
      toolDescription: "Record every question and the Government's answer, copied from the document, in order.",
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 16_000,
      temperature: 0,
    });
    if (res.stubbed) return fail("No AI provider is set up, so ForgeAXI could not read this layout.");
    if (!res.data) {
      log.warn("[qa-ai]", "read: structured parse failed", { parseError: res.parseError });
      return fail("ForgeAXI's reading came back in an unexpected format.");
    }
    const { pairs, dropped } = validateQaRead(res.data, input.text);
    if (pairs.length === 0) return fail("ForgeAXI found no answered questions in this file.");
    return { ok: true, pairs, dropped };
  } catch (err) {
    log.error("[qa-ai]", "read failed", { organizationId, error: err });
    return fail("ForgeAXI could not read this file's questions and answers.");
  }
}

export type QaSuggestResult = { ok: true; suggested: number; unchanged: number; left: number } | { ok: false; error: string };

export async function suggestQaChanges(input: { organizationId: string; solicitationId: string; actor: Actor }): Promise<QaSuggestResult> {
  const { organizationId, solicitationId } = input;
  const [sol] = await db
    .select({ id: solicitations.id, title: solicitations.title, agency: solicitations.agency, extractedRequirements: solicitations.extractedRequirements })
    .from(solicitations)
    .where(and(eq(solicitations.id, solicitationId), eq(solicitations.organizationId, organizationId)))
    .limit(1);
  if (!sol) return { ok: false, error: "Solicitation not found." };
  const waiting = await db
    .select({ id: solicitationQa.id, question: solicitationQa.question, answer: solicitationQa.answer, affectedRefs: solicitationQa.affectedRefs })
    .from(solicitationQa)
    .where(and(eq(solicitationQa.organizationId, organizationId), eq(solicitationQa.solicitationId, solicitationId), isNull(solicitationQa.suggestedAt)))
    .orderBy(asc(solicitationQa.createdAt), asc(solicitationQa.ordinal));
  if (waiting.length === 0) return { ok: false, error: "Every answer has a suggestion already." };
  const batch = waiting.slice(0, QA_SUGGEST_MAX_PAIRS);

  const reqs = activeRequirements((sol.extractedRequirements ?? []) as ReviewedRequirement[]).map((r) => ({ ref: r.ref ?? "", text: r.text }));
  const answers = batch.map((q, i) => {
    const refs = new Set((q.affectedRefs ?? []).map(normalizeRef));
    return {
      n: i + 1,
      question: q.question,
      answer: q.answer,
      requirements: reqs.filter((r) => r.ref && refs.has(normalizeRef(r.ref))).slice(0, 3),
    };
  });

  const refused = await charge(organizationId);
  if (refused) return { ok: false, error: refused };
  const fail = async (error: string): Promise<QaSuggestResult> => {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return { ok: false, error };
  };
  let suggestions: Map<number, string>;
  try {
    const prompt = buildQaSuggestPrompt({ solicitation: { title: sol.title, agency: sol.agency ?? "" }, answers });
    const res = await completeStructuredForTenant({
      organizationId,
      feature: "qa_suggest",
      schema: qaSuggestSchema,
      toolName: "record_qa_suggestions",
      toolDescription: "Record, for each numbered answer, what the proposal should change because of it (empty when nothing).",
      system: prompt.system,
      messages: prompt.messages,
      maxTokens: 8_000,
      temperature: 0.2,
      cacheSystem: true,
    });
    if (res.stubbed) return fail("No AI provider is set up, so ForgeAXI can't suggest changes.");
    if (!res.data) {
      log.warn("[qa-ai]", "suggest: structured parse failed", { parseError: res.parseError });
      return fail("ForgeAXI's suggestions came back in an unexpected format. Try again.");
    }
    suggestions = validateQaSuggest(res.data, answers.map((a) => a.n));
  } catch (err) {
    log.error("[qa-ai]", "suggest failed", { organizationId, solicitationId, error: err });
    return fail("ForgeAXI couldn't suggest changes. Try again.");
  }
  if (suggestions.size === 0) return fail("ForgeAXI's answer named none of the answers. Try again.");

  const now = new Date();
  let suggested = 0;
  let unchanged = 0;
  for (const a of answers) {
    const text = suggestions.get(a.n);
    if (text === undefined) continue;
    if (text) suggested++;
    else unchanged++;
    await db
      .update(solicitationQa)
      .set({ suggestion: text, suggestedAt: now })
      .where(and(eq(solicitationQa.organizationId, organizationId), inArray(solicitationQa.id, [batch[a.n - 1]!.id])));
  }
  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "solicitation.qa.suggest",
    resourceType: "solicitation",
    resourceId: solicitationId,
    metadata: { answers: answers.length, suggested, unchanged },
  });
  revalidatePath(`/solicitations/${solicitationId}`);
  return { ok: true, suggested, unchanged, left: waiting.length - suggested - unchanged };
}

/** The `qa_suggest` job: one run of "Suggest changes". */
export async function handleQaSuggest(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const res = await runAsAiUser(actor.userId, () =>
    suggestQaChanges({ organizationId: job.organizationId, solicitationId: job.resourceId, actor }),
  ).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  return {
    message: `${res.suggested} answer${res.suggested === 1 ? "" : "s"} with a suggested change, ${res.unchanged} changing nothing${res.left > 0 ? `; ${res.left} left: run it again` : ""}.`,
    href: aiJobHref("qa_suggest", job.resourceId),
  };
}
