/**
 * BL-STAB-15 part 4a — the Scout's searches and the Bid inbox's "Read the
 * bids" as background jobs (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5
 * group 1). Each handler does what the button's server action did (the
 * same run, writes and audit entry) and returns the ribbon's words and
 * link. `src/lib/ai-jobs.ts` starts them.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { runAsAiUser } from "@/lib/ai";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { recordAudit } from "@/lib/audit-log";
import { readInboundEmail } from "@/lib/inbound-bids";
import { JobPermanentError } from "@/lib/jobs";
import { runScoutForOrganization } from "@/lib/scout";
import { scoutJobCriteria, scoutRunMessage, type ScoutJobMode } from "@/lib/scout-job-logic";

/** A scout run started from the Scout tab's bar or Getting started; the payload says which. */
export async function handleScoutRun(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const organizationId = job.organizationId;
  const mode: ScoutJobMode = job.payload?.mode === "backfill" ? "backfill" : job.payload?.mode === "onboarding" ? "onboarding" : "search";
  const criteria = mode === "search" ? scoutJobCriteria(job.payload ?? {}) : null;
  const summary = await runAsAiUser(actor.userId, () =>
    runScoutForOrganization({
      organizationId,
      trigger: "manual",
      requestedByUserId: actor.userId,
      ...(mode === "backfill" ? { backfill: true } : {}),
      ...(criteria ? { criteria } : {}),
    }),
  ).catch(asJobError);
  await recordAudit({
    organizationId,
    actor,
    action: "scout.run",
    resourceType: "scout_run",
    resourceId: summary.runId ?? undefined,
    metadata: { ...summary, oneOff: !!criteria, backfill: mode === "backfill", ...(mode === "onboarding" ? { via: "onboarding" } : {}), jobId: job.id },
  });
  revalidate(["/pipeline/identify", "/opportunities/scout"]);
  return { message: scoutRunMessage(mode, summary), href: aiJobHref("scout_run", organizationId) };
}

/** "Read the bids" on a held, account or failed email: read again whatever its sender's standing. */
export async function handleInboundEmailRead(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const res = await runAsAiUser(actor.userId, () => readInboundEmail({ organizationId: job.organizationId, emailId: job.resourceId, actor, force: true })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  revalidate(["/pipeline/identify"]);
  return {
    message: res.bids === 0 ? "No bids in this email." : `${res.bids} bid${res.bids === 1 ? "" : "s"} read; ${res.created} new on the All tab.`,
    href: aiJobHref("inbound_email_read", job.resourceId),
  };
}
