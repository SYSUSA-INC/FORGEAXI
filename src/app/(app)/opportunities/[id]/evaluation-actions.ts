"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  opportunities,
  opportunityActivities,
  opportunityCompetitors,
  opportunityEvaluations,
  type OpportunityActivityKind,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit-log";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { applyOpportunityStage } from "@/lib/opportunity-stage";
import {
  changedFromAuto,
  EVALUATION_SCORE_KEYS,
  MANUAL_REASON_MAX,
  MANUAL_REASON_MIN,
  type EvaluationScoreKey,
  type ManualScores,
} from "@/lib/evaluation-auto";
import { loadAutoScores } from "@/lib/evaluation-auto-store";

async function ownsOpportunity(
  opportunityId: string,
  organizationId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.id, opportunityId),
        eq(opportunities.organizationId, organizationId),
      ),
    )
    .limit(1);
  return !!row;
}

export async function addActivityAction(input: {
  opportunityId: string;
  kind: OpportunityActivityKind;
  title?: string;
  body: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  if (!(await ownsOpportunity(input.opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }
  if (!input.body.trim() && !input.title?.trim()) {
    return { ok: false, error: "Add a title or body." };
  }

  const [row] = await db
    .insert(opportunityActivities)
    .values({
      organizationId,
      opportunityId: input.opportunityId,
      userId: actor.id,
      kind: input.kind,
      title: input.title?.trim() ?? "",
      body: input.body.trim(),
    })
    .returning({ id: opportunityActivities.id });

  if (row) {
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "opportunity.activity.create",
      resourceType: "opportunity_activity",
      resourceId: row.id,
      metadata: {
        opportunityId: input.opportunityId,
        kind: input.kind,
      },
    });
  }

  revalidatePath(`/opportunities/${input.opportunityId}`);
  return { ok: true, id: row!.id };
}

export async function deleteActivityAction(
  opportunityId: string,
  activityId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsOpportunity(opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }
  await db
    .delete(opportunityActivities)
    .where(
      and(
        eq(opportunityActivities.id, activityId),
        eq(opportunityActivities.opportunityId, opportunityId),
        eq(opportunityActivities.organizationId, organizationId),
      ),
    );
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.activity.delete",
    resourceType: "opportunity_activity",
    resourceId: activityId,
    metadata: { opportunityId },
  });
  revalidatePath(`/opportunities/${opportunityId}`);
  return { ok: true };
}

/**
 * BL-STAB-14b item 4 (owner, 2026-12-10) — the Evaluation tab's gate no
 * longer moves an opportunity to any stage: a stage moves by the
 * Pipeline's Move and Decide. What is left is walking away after Decide:
 * No bid or Lost, with a reason, checked here and kept in the audit entry
 * (convention 16).
 */
export async function closeOpportunityAction(
  opportunityId: string,
  outcome: "no_bid" | "lost",
  reasoning: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (outcome !== "no_bid" && outcome !== "lost") return { ok: false, error: "Choose No bid or Lost." };
  const reason = String(reasoning ?? "").trim();
  if (reason.length < 10) return { ok: false, error: "Say why, in a sentence (10 characters at least)." };
  if (!(await ownsOpportunity(opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }

  // BL-AIP-1 — one write path for stage changes: activity row, audit,
  // and the BL-13 rules event.
  await applyOpportunityStage({
    organizationId,
    opportunityId,
    stage: outcome,
    actor: { userId: actor.id, email: actor.email },
    reasoning: reason,
    source: "gate_decision",
  });

  revalidatePath(`/opportunities/${opportunityId}`);
  revalidatePath("/opportunities");
  revalidatePath("/pipeline");
  revalidatePath("/");
  return { ok: true };
}

export async function saveEvaluationAction(input: {
  opportunityId: string;
  strategicFit: number;
  customerRelationship: number;
  competitivePosture: number;
  resourceAvailability: number;
  financialAttractiveness: number;
  rationale: string;
  /** BL-EVAL-AUTO — why each score was moved away from its calculated value. */
  reasons?: Partial<Record<EvaluationScoreKey, string>>;
}): Promise<{ ok: true } | { ok: false; error: string; needReasons?: EvaluationScoreKey[] }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsOpportunity(input.opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const scores = Object.fromEntries(EVALUATION_SCORE_KEYS.map((k) => [k, clamp(input[k])])) as Record<EvaluationScoreKey, number>;

  // BL-EVAL-AUTO — a score moved away from its calculated value needs a reason (convention 16).
  const [existing] = await db
    .select({ manualScores: opportunityEvaluations.manualScores })
    .from(opportunityEvaluations)
    .where(and(eq(opportunityEvaluations.organizationId, organizationId), eq(opportunityEvaluations.opportunityId, input.opportunityId)))
    .limit(1);
  const auto = await loadAutoScores(organizationId, input.opportunityId);
  if (!auto) return { ok: false, error: "Opportunity not found." };
  const before: ManualScores = existing?.manualScores ?? {};
  const changed = changedFromAuto(scores, auto, before);
  const reasons: Partial<Record<EvaluationScoreKey, string>> = {};
  for (const k of changed) {
    const r = String(input.reasons?.[k] ?? "").trim().slice(0, MANUAL_REASON_MAX);
    if (r.length < MANUAL_REASON_MIN) {
      return { ok: false, error: "Say why each score was changed from its calculated value.", needReasons: changed };
    }
    reasons[k] = r;
  }
  const now = new Date().toISOString();
  const manualScores: ManualScores = {};
  for (const k of EVALUATION_SCORE_KEYS) {
    const a = auto[k].value;
    if (a == null || scores[k] === a) continue;
    const r = reasons[k];
    manualScores[k] = r ? { value: scores[k], auto: a, reason: r, at: now, byUserId: actor.id } : before[k]!;
  }

  await db
    .insert(opportunityEvaluations)
    .values({
      organizationId,
      opportunityId: input.opportunityId,
      ...scores,
      rationale: input.rationale.trim(),
      manualScores,
    })
    .onConflictDoUpdate({
      target: opportunityEvaluations.opportunityId,
      set: {
        ...scores,
        rationale: input.rationale.trim(),
        manualScores,
        updatedAt: new Date(),
      },
      // Never overwrite another company's row (BL-TENANT-AUDIT part 2d-1).
      setWhere: eq(opportunityEvaluations.organizationId, organizationId),
    });

  await db.insert(opportunityActivities).values({
    organizationId,
    opportunityId: input.opportunityId,
    userId: actor.id,
    kind: "evaluation_update",
    title: "Evaluation updated",
    body: "",
  });

  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.evaluation.save",
    resourceType: "opportunity_evaluation",
    resourceId: input.opportunityId,
    metadata: {
      opportunityId: input.opportunityId,
      ...scores,
      // BL-EVAL-AUTO — each score changed by hand this save: its calculated value, the new one, and why.
      manualChanges: Object.fromEntries(changed.map((k) => [k, { calculated: auto[k].value, value: scores[k], reason: reasons[k] }])),
      manualScores: Object.keys(manualScores),
    },
  });

  revalidatePath(`/opportunities/${input.opportunityId}`);
  return { ok: true };
}

export async function addCompetitorAction(input: {
  opportunityId: string;
  name: string;
  isIncumbent: boolean;
  pastPerformance?: string;
  strengths?: string;
  weaknesses?: string;
  notes?: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsOpportunity(input.opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }
  if (!input.name.trim()) return { ok: false, error: "Name is required." };

  const [row] = await db
    .insert(opportunityCompetitors)
    .values({
      organizationId,
      opportunityId: input.opportunityId,
      name: input.name.trim(),
      isIncumbent: input.isIncumbent,
      pastPerformance: input.pastPerformance?.trim() ?? "",
      strengths: input.strengths?.trim() ?? "",
      weaknesses: input.weaknesses?.trim() ?? "",
      notes: input.notes?.trim() ?? "",
    })
    .returning({ id: opportunityCompetitors.id });

  await db.insert(opportunityActivities).values({
    organizationId,
    opportunityId: input.opportunityId,
    userId: actor.id,
    kind: "competitor_update",
    title: `Added competitor: ${input.name.trim()}`,
    body: "",
  });

  if (row) {
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "opportunity.competitor.create",
      resourceType: "opportunity_competitor",
      resourceId: row.id,
      metadata: {
        opportunityId: input.opportunityId,
        name: input.name.trim(),
        isIncumbent: input.isIncumbent,
      },
    });
  }

  revalidatePath(`/opportunities/${input.opportunityId}`);
  return { ok: true, id: row!.id };
}

export async function updateCompetitorAction(
  competitorId: string,
  opportunityId: string,
  input: {
    name: string;
    isIncumbent: boolean;
    pastPerformance?: string;
    strengths?: string;
    weaknesses?: string;
    notes?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsOpportunity(opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }
  await db
    .update(opportunityCompetitors)
    .set({
      name: input.name.trim(),
      isIncumbent: input.isIncumbent,
      pastPerformance: input.pastPerformance?.trim() ?? "",
      strengths: input.strengths?.trim() ?? "",
      weaknesses: input.weaknesses?.trim() ?? "",
      notes: input.notes?.trim() ?? "",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(opportunityCompetitors.id, competitorId),
        eq(opportunityCompetitors.opportunityId, opportunityId),
        eq(opportunityCompetitors.organizationId, organizationId),
      ),
    );
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.competitor.update",
    resourceType: "opportunity_competitor",
    resourceId: competitorId,
    metadata: {
      opportunityId,
      name: input.name.trim(),
      isIncumbent: input.isIncumbent,
    },
  });
  revalidatePath(`/opportunities/${opportunityId}`);
  return { ok: true };
}

export async function removeCompetitorAction(
  competitorId: string,
  opportunityId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsOpportunity(opportunityId, organizationId))) {
    return { ok: false, error: "Opportunity not found." };
  }
  await db
    .delete(opportunityCompetitors)
    .where(
      and(
        eq(opportunityCompetitors.id, competitorId),
        eq(opportunityCompetitors.opportunityId, opportunityId),
        eq(opportunityCompetitors.organizationId, organizationId),
      ),
    );
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "opportunity.competitor.delete",
    resourceType: "opportunity_competitor",
    resourceId: competitorId,
    metadata: { opportunityId },
  });
  revalidatePath(`/opportunities/${opportunityId}`);
  return { ok: true };
}

// `listActivities` used to be exported from this "use server" file with
// no auth gate and no tenant scope — a callable endpoint that returned
// any opportunity's timeline by id. Nothing called it; removed in
// BL-AIP-1. The activity page reads through its own scoped query.
