import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { opportunities, scoutCandidates } from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { applyOpportunityStage } from "@/lib/opportunity-stage";
import { stageFor } from "@/lib/scout";

/**
 * BL-SCOUT-UNDO-ADD (owner, 2026-12-09: "if anyone accidentally adds to
 * pipeline, how can they remove it"; decided "Remove, back to Scout") —
 * take back an "Add to pipeline" from Scout.
 *
 * Offered while the opportunity is still at the stage Scout put it in
 * (Identified, or Evaluated for a Sources Sought, RFI or Special Notice)
 * and its Scout find is still marked added. The opportunity is filed
 * under Canceled pursuit (stage no_bid) with the reason "Added by
 * mistake", the find goes back to Scout as not yet reviewed, and its
 * grade is withdrawn so Scout does not learn from the accidental add.
 * Nothing is erased: the opportunity keeps its documents and timeline.
 */
export const ADDED_BY_MISTAKE = "Added by mistake";

type Actor = { userId: string | null; email?: string | null };

/** The Scout find behind an opportunity that can still be taken back, or null. */
export async function scoutUndoCandidate(organizationId: string, opportunityId: string): Promise<{ candidateId: string } | null> {
  const [row] = await db
    .select({ candidateId: scoutCandidates.id, noticeType: scoutCandidates.noticeType, stage: opportunities.stage })
    .from(scoutCandidates)
    .innerJoin(opportunities, and(eq(opportunities.id, scoutCandidates.opportunityId), eq(opportunities.organizationId, scoutCandidates.organizationId)))
    .where(
      and(
        eq(scoutCandidates.organizationId, organizationId),
        eq(opportunities.organizationId, organizationId),
        eq(scoutCandidates.opportunityId, opportunityId),
        eq(scoutCandidates.status, "imported"),
      ),
    )
    .limit(1);
  if (!row || row.stage !== stageFor(row.noticeType)) return null;
  return { candidateId: row.candidateId };
}

export async function removeAddedByMistake(input: { organizationId: string; opportunityId: string; actor: Actor }): Promise<{ ok: true; candidateId: string } | { ok: false; error: string }> {
  const { organizationId, opportunityId } = input;
  const found = await scoutUndoCandidate(organizationId, opportunityId);
  if (!found) return { ok: false, error: "This opportunity can't be taken back to Scout: it did not come from Scout, or it has moved on since it was added." };

  // The find first, guarded by its status, so a second click changes nothing.
  const now = new Date();
  const back = await db
    .update(scoutCandidates)
    .set({ status: "new", grade: null, decidedByUserId: null, decidedAt: null, opportunityId: null, updatedAt: now })
    .where(and(eq(scoutCandidates.id, found.candidateId), eq(scoutCandidates.organizationId, organizationId), eq(scoutCandidates.status, "imported")))
    .returning({ id: scoutCandidates.id, noticeId: scoutCandidates.noticeId });
  if (back.length === 0) return { ok: false, error: "It has already been taken back." };

  const moved = await applyOpportunityStage({
    organizationId,
    opportunityId,
    stage: "no_bid",
    actor: input.actor,
    reasoning: ADDED_BY_MISTAKE,
    source: "added_by_mistake",
  });

  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "scout.candidate.unimport",
    resourceType: "scout_candidate",
    resourceId: found.candidateId,
    metadata: {
      noticeId: back[0]!.noticeId,
      opportunityId,
      fromStage: moved.from,
      // Convention 16 — the reason the step was taken, with the step it covered.
      step: "scout.remove_from_pipeline",
      reason: ADDED_BY_MISTAKE,
    },
  });
  return { ok: true, candidateId: found.candidateId };
}
