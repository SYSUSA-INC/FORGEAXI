import { recordLessonApplications } from "@/lib/lessons-read";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { completeForTenant } from "@/lib/ai";
import { SECTION_DRAFT_PROMPT_VERSION } from "@/lib/ai-prompts";
import { isTruncatedStop } from "@/lib/ai-stop";
import type { DraftStreamEvent } from "@/lib/ai-stream-types";
import { requireApiTenant } from "@/lib/api-tenant";
import { extractCitationStats, type CitationVerification } from "@/lib/citations";
import { verifyDraftCitations } from "@/lib/citation-verify";
import { log } from "@/lib/log";
import {
  captureDraftSignal,
  DRAFT_MODES,
  prepareSectionDraft,
} from "@/lib/section-draft";
import { encodeSseEvent, sseHeaders } from "@/lib/sse";
import {
  enforceQuota,
  ensureFeature,
  FeatureGateError,
  QuotaExceededError,
  refundQuota,
} from "@/lib/subscription-gates";
import { fromPlainText } from "@/lib/tiptap-doc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Drafts of 2200 tokens stream in well under this; the ceiling exists so
// a stalled provider cannot pin a function indefinitely.
export const maxDuration = 120;

/**
 * BL-AI-STREAMING — streamed section draft.
 *
 * Same gates, context assembly, quota semantics and draft-signal capture
 * as `generateSectionDraftAction`; the difference is the response body:
 * SSE `delta` events as text arrives, then one `done` event carrying the
 * same payload the action returns, or an `error` event. Quota and
 * telemetry are recorded by the gateway once the full text is known.
 */
const bodySchema = z.object({
  sectionId: z.string().uuid(),
  mode: z.enum(DRAFT_MODES as [string, ...string[]]),
  /** BL-FB-GEN-CITE — require inline citations against Brain sources. BL-AIP-5: on by default. */
  cite: z.boolean().optional().default(true),
  /**
   * BL-AIP-2 — the section text as it stands in the editor, so Improve /
   * Tighten work on what the writer sees rather than the last saved copy.
   */
  currentBodyPlain: z.string().max(60_000).optional(),
  /** BL-FB-SCAN-TONE — the tone check's click-to-fix guidance for Improve mode. */
  hint: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const { user, organizationId } = tenant.ctx;

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request." },
      { status: 400 },
    );
  }
  const mode = body.mode as (typeof DRAFT_MODES)[number];

  // BL-16 — feature flag + request quota, identical to the action.
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 402 });
    }
    throw err;
  }

  const prepared = await prepareSectionDraft({
    organizationId,
    sectionId: body.sectionId,
    mode,
    cite: body.cite,
    currentBodyPlain: body.currentBodyPlain,
    hint: body.hint,
  });
  if (!prepared.ok) {
    await refundQuota(organizationId, "aiRequestsPerMonth");
    return NextResponse.json({ ok: false, error: prepared.error }, { status: 400 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (ev: DraftStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeSseEvent(ev));
        } catch {
          // Client went away; keep generating so quota/telemetry stay
          // accurate, but stop trying to write.
          closed = true;
        }
      };

      try {
        // BL-FB-GEN-CITE — the legend is known before generation starts;
        // ship it first so markers resolve as they stream in.
        if (body.cite) {
          send({
            type: "sources",
            sources: prepared.sources,
            stubbed: prepared.sourcesStubbed,
          });
        }

        const ai = await completeForTenant({
          organizationId,
          feature: "section_draft",
          variant: body.cite ? `${mode}+cite` : mode,
          promptVersion: SECTION_DRAFT_PROMPT_VERSION,
          system: prepared.prompt.system,
          messages: prepared.prompt.messages,
          maxTokens: prepared.maxTokens,
          temperature: prepared.temperature,
          cacheSystem: true,
          onDelta: (text) => send({ type: "delta", text }),
        });

        let text = (ai.text ?? "").trim();
        if (!text) {
          await refundQuota(organizationId, "aiRequestsPerMonth");
          send({ type: "error", error: "AI returned an empty response." });
          return;
        }

        // BL-AIP-5 — verifier pass after the stream: the `done` payload
        // carries the checked text (invented markers dropped, unsupported
        // sentences flagged, and, BL-AIX Phase 1d, uncited figures flagged
        // even with no sources), which the panel renders in place of the
        // streamed preview.
        let verification: CitationVerification | undefined;
        if (body.cite && !ai.stubbed) {
          const verified = await verifyDraftCitations({
            organizationId,
            text,
            sources: prepared.sources,
            knownText: prepared.knownText,
          });
          text = verified.text;
          verification = verified.verification;
        }
        const truncated = isTruncatedStop(ai.stopReason);

        const signalId = await captureDraftSignal({
          organizationId,
          proposalId: prepared.proposalId,
          sectionId: body.sectionId,
          createdByUserId: user.id,
          mode,
          sectionKind: prepared.sectionKind,
          draftText: text,
          stubbed: ai.stubbed,
        });
        // BL-LESSONS-LOOP 4b — a draft that cites "[Lesson n]" records an application.
        if (!ai.stubbed && prepared.lessons.length > 0) {
          await recordLessonApplications({ organizationId, proposalId: prepared.proposalId, sectionId: body.sectionId, userId: user.id, draftText: text, offered: prepared.lessons });
        }

        send({
          type: "done",
          result: {
            mode,
            text,
            bodyDoc: fromPlainText(text),
            provider: ai.provider,
            model: ai.model,
            stubbed: ai.stubbed,
            inputTokens: ai.inputTokens,
            outputTokens: ai.outputTokens,
            generatedAt: new Date().toISOString(),
            signalId,
            truncated,
            ...(body.cite
              ? {
                  sources: prepared.sources,
                  citations: extractCitationStats(text),
                  sourcesStubbed: prepared.sourcesStubbed,
                  verification,
                }
              : {}),
          },
        });
      } catch (err) {
        await refundQuota(organizationId, "aiRequestsPerMonth").catch(() => {});
        log.error("[api/ai/draft]", "stream failed", { error: err });
        send({
          type: "error",
          // BL-TENANT-AUDIT part 2a (R-2): the detail is in the log above.
          error: "AI request failed. Try again in a moment.",
        });
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
