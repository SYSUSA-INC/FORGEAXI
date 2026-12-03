"use server";

import { revalidatePath } from "next/cache";
import { recordAudit } from "@/lib/audit-log";
import { requireAuth, requireCurrentOrg, requireOrgAdmin } from "@/lib/auth-helpers";
import {
  answerScoutSuggestion,
  decideScoutCandidate,
  resetScoutLearning,
  restoreScoutCandidate,
  runScoutForOrganization,
  saveScoutProfile,
  setScoutLearning,
  type ScoutDecideResult,
} from "@/lib/scout";
import type { ScoutDecision, ScoutProfileView, ScoutRunSummary } from "@/lib/scout-logic";

/**
 * BL-AIP-7b — the Scout page's actions. Settings and "run now" are for
 * org admins; import / dismiss is for any member, since importing is
 * the same as creating an opportunity by hand.
 */

function splitTerms(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function saveScoutProfileAction(input: {
  enabled: boolean;
  keywords: string;
  extraNaics: string;
  postedDaysBack: number;
  focusAgencies?: string;
  agencyMode?: string;
  excludedNaics?: string;
  excludedAgencies?: string;
  skipIneligibleSetAsides?: boolean;
}): Promise<{ ok: true; profile: ScoutProfileView } | { ok: false; error: string }> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    const profile = await saveScoutProfile({
      organizationId,
      patch: {
        enabled: !!input.enabled,
        keywords: splitTerms(String(input.keywords ?? "")),
        extraNaics: splitTerms(String(input.extraNaics ?? "")),
        postedDaysBack: Number(input.postedDaysBack) || 3,
        // Agency names hold commas ("Defense, Department of"), so the list is split on semicolons and lines only.
        ...(typeof input.focusAgencies === "string" ? { focusAgencies: input.focusAgencies.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean) } : {}),
        ...(input.agencyMode === "only" || input.agencyMode === "prefer" ? { agencyMode: input.agencyMode } : {}),
        // BL-SCOUT-WHY part 2 — the leave-out settings, where a suggestion's change can be taken back.
        ...(typeof input.excludedNaics === "string" ? { excludedNaics: splitTerms(input.excludedNaics) } : {}),
        ...(typeof input.excludedAgencies === "string" ? { excludedAgencies: input.excludedAgencies.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean) } : {}),
        ...(typeof input.skipIneligibleSetAsides === "boolean" ? { skipIneligibleSetAsides: input.skipIneligibleSetAsides } : {}),
      },
      actor: { userId: actor.id, email: actor.email },
    });
    revalidatePath("/pipeline/identify");
    return { ok: true, profile };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not save." };
  }
}

/**
 * BL-SCOUT-LEARN — an org admin switches learning from outcomes on or off,
 * or resets what it reads. Neither deletes any history; both are audited.
 */
export async function setScoutLearningAction(input: { enabled: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    await setScoutLearning({ organizationId, enabled: !!input.enabled, actor: { userId: actor.id, email: actor.email } });
    revalidatePath("/pipeline/identify");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not save." };
  }
}

export async function resetScoutLearningAction(): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    await resetScoutLearning({ organizationId, actor: { userId: actor.id, email: actor.email } });
    revalidatePath("/pipeline/identify");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reset." };
  }
}

/**
 * Run the scout now: with the saved criteria, or (BL-SCOUT-ONEPAGE, the
 * search bar's Search) once with the bar's, which changes nothing saved.
 */
export async function runScoutNowAction(criteria?: { keywords: string; extraNaics: string; postedDaysBack: number }, opts?: { backfill?: boolean }): Promise<
  { ok: true; summary: ScoutRunSummary } | { ok: false; error: string }
> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    const summary = await runScoutForOrganization({
      organizationId,
      trigger: "manual",
      requestedByUserId: actor.id,
      ...(opts?.backfill && !criteria ? { backfill: true } : {}),
      ...(criteria
        ? {
            criteria: {
              keywords: splitTerms(String(criteria.keywords ?? "")),
              extraNaics: splitTerms(String(criteria.extraNaics ?? "")),
              postedDaysBack: Number(criteria.postedDaysBack) || 3,
            },
          }
        : {}),
    });
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "scout.run",
      resourceType: "scout_run",
      resourceId: summary.runId ?? undefined,
      metadata: { ...summary, oneOff: !!criteria, backfill: !!opts?.backfill && !criteria },
    });
    revalidatePath("/pipeline/identify");
    return { ok: true, summary };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Run failed." };
  }
}

export async function decideScoutCandidateAction(
  candidateId: string,
  decision: ScoutDecision,
  why?: { reasons: string[]; note?: string },
): Promise<ScoutDecideResult> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (decision !== "imported" && decision !== "dismissed") {
    return { ok: false, error: "Unknown decision." };
  }
  const res = await decideScoutCandidate({
    organizationId,
    candidateId,
    decision,
    reasons: Array.isArray(why?.reasons) ? why.reasons.filter((r): r is string => typeof r === "string").slice(0, 20) : undefined,
    note: typeof why?.note === "string" ? why.note : undefined,
    actor: { userId: actor.id, email: actor.email },
  });
  if (res.ok) {
    revalidatePath("/pipeline/identify");
    revalidatePath("/opportunities");
    revalidatePath("/");
  }
  return res;
}

/**
 * BL-SCOUT-REJECTED — "Put back" on the Rejected tab: the find returns to
 * Not yet reviewed and its reasons are withdrawn. Any member, as rejecting is.
 */
export async function restoreScoutCandidateAction(candidateId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await restoreScoutCandidate({ organizationId, candidateId: String(candidateId ?? ""), actor: { userId: actor.id, email: actor.email } });
  if (res.ok) revalidatePath("/pipeline/identify");
  return res;
}

/**
 * BL-SCOUT-WHY part 2 — an org admin accepts or declines one of Scout's
 * suggestions. Nothing changes without this click; both are audited.
 */
export async function answerScoutSuggestionAction(input: { key: string; accept: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const { organizationId } = await requireCurrentOrg();
  const actor = await requireOrgAdmin(organizationId);
  try {
    const res = await answerScoutSuggestion({ organizationId, key: String(input.key ?? ""), accept: input.accept === true, actor: { userId: actor.id, email: actor.email } });
    if (res.ok) revalidatePath("/pipeline/identify");
    return res;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not save." };
  }
}
