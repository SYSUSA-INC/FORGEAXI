/**
 * BL-23 AI runners — solicitation review and question generator (the
 * older per-document capability matrix was removed by BL-STAB-14b item 1). Each is a thin wrapper around the AI gateway with stub-
 * mode handling and zod validation, mirroring the pattern from
 * `solicitation-extract.ts` and `ebuy-extract.ts`.
 *
 * BL-STAB-9 — every answer is sized to fit its output limit whatever the
 * size of the RFP: the review asks only for judgement (its requirements
 * and Sections L/M come from the parse), and the question
 * generator reads a bounded, prioritised list.
 */
import { completeStructuredForTenant } from "@/lib/ai";
import {
  buildQuestionGeneratorPrompt,
  buildSolicitationReviewPrompt,
  QUESTION_CATEGORIES,
  questionSetSchema,
  solicitationReviewSchema,
  type QuestionSetVerdict,
  type SolicitationReviewVerdict,
} from "@/lib/ai-prompts-bl23";
import type { SolicitationReviewResult } from "@/db/schema";
import { log } from "@/lib/log";
import { choiceOf } from "@/lib/zod-tolerant";

type Ok<T> = {
  ok: true;
  data: T;
  provider: string;
  model: string;
  stubbed: boolean;
};
type Err = { ok: false; error: string };

type ReviewRequirement = SolicitationReviewResult["requirements"][number];
type ReviewFactor = SolicitationReviewResult["evaluationFactors"][number];

// ────────────────────────────────────────────────────────────────────
// 1. Solicitation review
// ────────────────────────────────────────────────────────────────────

export async function aiRunSolicitationReview(input: {
  organizationId: string;
  title: string;
  fileName: string;
  rawText: string;
  /** What the parse already holds, given to the model as context. */
  basis?: { requirementCount: number; factors: string[] };
  /** BL-AIX Phase 1i-2 — pin a candidate model (eval runs); unset follows routing. */
  model?: string;
}): Promise<Ok<SolicitationReviewVerdict> | Err> {
  if (!input.rawText.trim()) {
    return {
      ok: false,
      error:
        "Solicitation has no extracted text yet. Wait for the upload pipeline to finish, or re-upload the file.",
    };
  }

  try {
    const prompt = buildSolicitationReviewPrompt(input);
    const ai = await completeStructuredForTenant({
      organizationId: input.organizationId,
      feature: "solicitation_review",
      model: input.model || undefined,
      schema: solicitationReviewSchema,
      toolName: "record_solicitation_review",
      system: prompt.system,
      messages: prompt.messages,
      // A summary, four short fields and two short lists: about 600 tokens.
      maxTokens: 2000,
      temperature: 0.1,
      cacheSystem: true,
    });

    if (ai.stubbed) {
      return { ok: true, provider: ai.provider, model: ai.model, stubbed: true, data: stubReviewVerdict() };
    }

    if (!ai.data) {
      log.error("[aiRunSolicitationReview]", "parse", { error: ai.parseError, viaTool: ai.viaTool, stopReason: ai.stopReason });
      return { ok: false, error: ai.parseError ?? "AI response did not match the expected shape." };
    }

    return { ok: true, provider: ai.provider, model: ai.model, stubbed: false, data: ai.data };
  } catch (err) {
    log.error("[aiRunSolicitationReview]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Review failed.",
    };
  }
}

// ────────────────────────────────────────────────────────────────────
// 3. Question generator
// ────────────────────────────────────────────────────────────────────

/** At most 60 requirements are shown: mandatory ones first, in document order. */
export function questionRequirements(requirements: ReviewRequirement[]): ReviewRequirement[] {
  const order = { shall: 0, should: 1, may: 2 } as const;
  return requirements
    .map((r, i) => ({ r, i }))
    .sort((a, b) => order[a.r.kind] - order[b.r.kind] || a.i - b.i)
    .slice(0, 60)
    .map((x) => x.r);
}

export async function aiRunQuestionGenerator(input: {
  organizationId: string;
  solicitationTitle: string;
  agency: string;
  reviewSummary: string;
  sectionL: string[];
  sectionM: string[];
  requirements: ReviewRequirement[];
  evaluationFactors: ReviewFactor[];
  flaggedQuestions: string[];
}): Promise<Ok<QuestionSetVerdict> | Err> {
  try {
    const prompt = buildQuestionGeneratorPrompt({ ...input, requirements: questionRequirements(input.requirements) });
    const ai = await completeStructuredForTenant({
      organizationId: input.organizationId,
      feature: "question_generator",
      schema: questionSetSchema,
      toolName: "record_question_set",
      system: prompt.system,
      messages: prompt.messages,
      // Up to 25 questions of two sentences plus a one-line rationale.
      maxTokens: 6000,
      temperature: 0.2,
      cacheSystem: true,
    });

    if (ai.stubbed) {
      return { ok: true, provider: ai.provider, model: ai.model, stubbed: true, data: stubQuestionVerdict() };
    }

    if (!ai.data) {
      log.error("[aiRunQuestionGenerator]", "parse", { error: ai.parseError, viaTool: ai.viaTool, stopReason: ai.stopReason });
      return { ok: false, error: ai.parseError ?? "AI response did not match the expected shape." };
    }

    const used = new Set<string>();
    const perCategory = new Map<string, number>();
    const questions = ai.data.questions.map((q) => {
      const category = choiceOf(QUESTION_CATEGORIES, q.category, "scope_ambiguity");
      const n = (perCategory.get(category) ?? 0) + 1;
      perCategory.set(category, n);
      let id = q.id.trim().slice(0, 40);
      if (!id || used.has(id)) id = `q_${category}_${n}`;
      used.add(id);
      return { id, category, text: q.text.trim(), rationale: q.rationale.trim(), sectionRef: q.sectionRef.trim().slice(0, 64) };
    });
    if (questions.length === 0) return { ok: false, error: "The AI returned no usable questions. Try again." };
    return { ok: true, provider: ai.provider, model: ai.model, stubbed: false, data: { questions } };
  } catch (err) {
    log.error("[aiRunQuestionGenerator]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Question generation failed.",
    };
  }
}

// ────────────────────────────────────────────────────────────────────
// Stub-mode payloads — let the UI flow render with deterministic
// placeholder data so capture managers can demo / test the UI even
// without an Anthropic key configured.
// ────────────────────────────────────────────────────────────────────

function stubReviewVerdict(): SolicitationReviewVerdict {
  return {
    summary:
      "AI document review is in stub mode. Set ANTHROPIC_API_KEY on Vercel to enable a real review against your uploaded RFP. The requirements, Sections L and M and evaluation factors below come from the parse.",
    periodOfPerformance: "",
    placeOfPerformance: "",
    setAside: "",
    mandatoryCertifications: [],
    flaggedQuestions: [],
  };
}

function stubQuestionVerdict(): QuestionSetVerdict {
  return {
    questions: [
      {
        id: "q_stub_1",
        category: "submission_logistics",
        text: "Will Q&A submissions be made via the SAM.gov portal or directly to the contracting officer's email?",
        rationale:
          "Stub-mode placeholder. Real question generation requires the live AI provider.",
        sectionRef: "L.7",
      },
    ],
  };
}
