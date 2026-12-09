"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { opportunities, type OpportunityStage } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { applyOpportunityStage } from "@/lib/opportunity-stage";
import { canonicalStage, STAGE_LABELS } from "@/lib/opportunity-types";
import { pipelineNextStep } from "@/lib/pipeline-next";
import { isExpired } from "@/lib/opportunity-expired";
import { removeAddedByMistake } from "@/lib/scout-undo";

/**
 * BL-PIPELINE-FLOW — the button beside an opportunity on the Pipeline
 * page ("Move to Evaluate", "Move to Qualify", …): one step down the
 * funnel. The page says which stage it saw (`from`); if the opportunity
 * has moved since, nothing changes, so a double click never skips a
 * stage. The move goes through the one stage write path (timeline row,
 * audit, rules event).
 */
export async function movePipelineStageAction(
  opportunityId: string,
  from: OpportunityStage,
): Promise<{ ok: true; to: OpportunityStage } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const [row] = await db
    .select({ stage: opportunities.stage, responseDueDate: opportunities.responseDueDate })
    .from(opportunities)
    .where(and(eq(opportunities.id, String(opportunityId ?? "")), eq(opportunities.organizationId, organizationId)))
    .limit(1);
  if (!row) return { ok: false, error: "Opportunity not found." };
  if (canonicalStage(row.stage) !== canonicalStage(from)) {
    return { ok: false, error: `It is at ${STAGE_LABELS[row.stage]} now. The page has been refreshed.` };
  }
  // BL-PIPELINE-EXPIRED — an expired opportunity shows "Expired", not a move; a stale page cannot move it either.
  if (isExpired(row)) return { ok: false, error: "Its close date has passed, so it is expired. Correct the date on the opportunity to move it on." };
  const next = pipelineNextStep(row.stage);
  if (!next || next.kind !== "move") return { ok: false, error: "This stage has no next step here." };

  await applyOpportunityStage({
    organizationId,
    opportunityId,
    stage: next.to,
    actor: { userId: actor.id, email: actor.email },
    source: "pipeline_move",
  });

  revalidatePath("/pipeline");
  revalidatePath("/opportunities");
  revalidatePath(`/opportunities/${opportunityId}`);
  revalidatePath("/");
  return { ok: true, to: next.to };
}

/**
 * BL-SCOUT-UNDO-ADD (owner, 2026-12-09; decided "Remove, back to Scout") —
 * "Remove from pipeline" on an opportunity Scout added that has not moved
 * on, and "Undo" on the Pipeline page's "Added to the pipeline" line. Any
 * member, as adding is. Filed under Canceled pursuit, "Added by mistake";
 * the find returns to Scout as not yet reviewed. Audited.
 */
export async function removeFromPipelineAction(opportunityId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await removeAddedByMistake({ organizationId, opportunityId: String(opportunityId ?? ""), actor: { userId: actor.id, email: actor.email } });
  if (!res.ok) return res;
  revalidatePath("/pipeline");
  revalidatePath("/pipeline/identify");
  revalidatePath("/opportunities");
  revalidatePath(`/opportunities/${opportunityId}`);
  revalidatePath("/");
  return { ok: true };
}
