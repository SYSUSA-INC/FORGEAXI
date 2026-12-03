"use server";

import { startAiJob, type StartAiJobResult } from "@/lib/ai-jobs";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import type { BriefFeedback, BriefTrack, StoredBrief } from "@/lib/brief-logic";
import {
  getBriefTrack,
  latestBrief,
  setBriefFeedback,
  toStoredBrief,
} from "@/lib/briefs";
import { log } from "@/lib/log";

/**
 * BL-AIP-7a — the pursuit brief is generated, stored, grounded and
 * graded in `src/lib/briefs.ts`; these actions keep the gates.
 */

/**
 * BL-STAB-15 part 2a — the brief runs in the background: this returns as
 * soon as the job is queued (or joins the one already running), so the
 * page stays free; the ribbon says when the brief is ready.
 */
export async function startOpportunityBriefAction(
  opportunityId: string,
  options: { force?: boolean } = {},
): Promise<StartAiJobResult> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const id = String(opportunityId ?? "");
  try {
    return await startAiJob({
      organizationId,
      actor: { userId: user.id, email: user.email },
      kind: "opportunity_brief",
      resourceId: id,
      options: { force: options?.force === true },
    });
  } catch (err) {
    log.error("[startOpportunityBriefAction]", "could not start the brief", { opportunityId: id, error: err });
    return { ok: false, error: "The brief could not be started just now. Try again." };
  }
}

export async function getLatestOpportunityBriefAction(
  opportunityId: string,
): Promise<{ brief: StoredBrief | null; track: BriefTrack }> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const [row, track] = await Promise.all([
    latestBrief({ organizationId, kind: "pursuit", opportunityId }),
    getBriefTrack({ organizationId }),
  ]);
  return { brief: row ? toStoredBrief(row) : null, track };
}

export async function setBriefFeedbackAction(
  briefId: string,
  feedback: BriefFeedback,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (feedback !== "useful" && feedback !== "not_useful") {
    return { ok: false, error: "Invalid feedback." };
  }
  return setBriefFeedback({
    organizationId,
    briefId,
    feedback,
    actor: { userId: user.id, email: user.email },
  });
}
