/**
 * BL-9 Slice 7 — load a tenant's recent track-changes decisions and
 * summarise them for the section drafter.
 *
 * Prefers decisions made on sections of the same kind (an executive
 * summary is edited differently from a pricing volume); when the kind
 * has too few rows it falls back to the org's decisions across kinds.
 * Best-effort: any failure returns null and the draft proceeds without
 * this signal, like every other pattern-intel input.
 *
 * BL-NAV-LIFECYCLE 5d-2 — with enough decisions (the same minimum of
 * five), the tenant's weekly style note for the section kind rides along
 * as `styleNote`. A golden-eval case gets none: the stored note cannot
 * leave out the case's own proposal.
 */
import "server-only";

import { and, desc, eq, gte, ne } from "drizzle-orm";
import { db } from "@/db";
import { sectionChangeDecisions } from "@/db/schema";
import {
  EDIT_FEEDBACK_MIN_SAMPLE,
  summarizeEditDecisions,
  type EditDecisionInput,
  type EditFeedbackSummary,
} from "@/lib/edit-feedback-summary";
import { log } from "@/lib/log";
import { getStyleNoteView } from "@/lib/style-note";
import { isAiAuthor } from "@/lib/tracked-diff";

const WINDOW_DAYS = 180;
const SAMPLE_LIMIT = 300;
/** Below this many same-kind rows, widen to every section kind. */
const KIND_MIN_ROWS = 20;

export async function gatherEditFeedbackForSection(input: {
  organizationId: string;
  sectionKind: string;
  /** BL-AIX Phase 1c — a golden-eval case: its own proposal's decisions quote the winning text. */
  excludeProposalId?: string;
}): Promise<EditFeedbackSummary | null> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  try {
    const byKind = await loadDecisions({
      organizationId: input.organizationId,
      since,
      sectionKind: input.sectionKind,
      excludeProposalId: input.excludeProposalId,
    });
    const rows =
      byKind.length >= KIND_MIN_ROWS
        ? byKind
        : await loadDecisions({ organizationId: input.organizationId, since, excludeProposalId: input.excludeProposalId });
    if (rows.length < EDIT_FEEDBACK_MIN_SAMPLE) return null;
    const summary = summarizeEditDecisions(rows, { windowDays: WINDOW_DAYS });
    if (!summary || input.excludeProposalId) return summary;
    const styleNote = await getStyleNoteView({ organizationId: input.organizationId, sectionKind: input.sectionKind });
    return styleNote ? { ...summary, styleNote } : summary;
  } catch (err) {
    log.warn("[edit-feedback]", "decision load failed", { error: err });
    return null;
  }
}

async function loadDecisions(input: {
  organizationId: string;
  since: Date;
  sectionKind?: string;
  excludeProposalId?: string;
}): Promise<EditDecisionInput[]> {
  const scope = and(
    eq(sectionChangeDecisions.organizationId, input.organizationId),
    input.excludeProposalId ? ne(sectionChangeDecisions.proposalId, input.excludeProposalId) : undefined,
  );
  const where = input.sectionKind
    ? and(
        scope,
        eq(sectionChangeDecisions.sectionKind, input.sectionKind),
        gte(sectionChangeDecisions.createdAt, input.since),
      )
    : and(scope, gte(sectionChangeDecisions.createdAt, input.since));

  const rows = await db
    .select({
      changeType: sectionChangeDecisions.changeType,
      decision: sectionChangeDecisions.decision,
      text: sectionChangeDecisions.changeText,
      createdAt: sectionChangeDecisions.createdAt,
      authorUserId: sectionChangeDecisions.authorUserId,
      bulk: sectionChangeDecisions.bulk,
      wordCount: sectionChangeDecisions.wordCount,
    })
    // isolation: `where` is built on `scope`, which starts with sectionChangeDecisions.organizationId
    .from(sectionChangeDecisions)
    .where(where)
    .orderBy(desc(sectionChangeDecisions.createdAt))
    .limit(SAMPLE_LIMIT);

  return rows
    .filter(
      (r) =>
        (r.changeType === "insert" || r.changeType === "delete") &&
        (r.decision === "accept" || r.decision === "reject"),
    )
    .map((r) => ({
      changeType: r.changeType as "insert" | "delete",
      decision: r.decision as "accept" | "reject",
      text: r.text,
      createdAt: r.createdAt,
      // BL-AIX Phase 0b — FORGE AI's own suggestions are judged, not imitated.
      fromAi: isAiAuthor(r.authorUserId),
      bulk: r.bulk,
      wordCount: r.wordCount,
    }));
}
