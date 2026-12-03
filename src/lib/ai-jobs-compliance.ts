/**
 * BL-STAB-15 part 3d — the compliance matrix's "Run pre-flight" as a
 * background job (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §5 group 1).
 * The handler does what the button's server action did (the same gates,
 * rate limit, writes, metering and audit entry) and returns the ribbon's
 * words and link. `src/lib/ai-jobs.ts` starts it.
 */
import "server-only";

import type { BackgroundJob } from "@/db/schema";
import { runAsAiUser } from "@/lib/ai";
import { aiJobHref } from "@/lib/ai-jobs-policy";
import { asJobError, jobActor, revalidate } from "@/lib/ai-jobs";
import { runCompliancePreflight } from "@/lib/compliance-preflight";
import { JobPermanentError } from "@/lib/jobs";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export async function handleProposalPreflight(job: BackgroundJob): Promise<{ message: string; href: string }> {
  const actor = await jobActor(job);
  const proposalId = job.resourceId;
  const res = await runAsAiUser(actor.userId, () => runCompliancePreflight({ organizationId: job.organizationId, proposalId, actor })).catch(asJobError);
  if (!res.ok) throw new JobPermanentError(res.error);
  const href = aiJobHref("proposal_preflight", proposalId);
  revalidate([href]);
  return {
    message:
      `${res.limit ? "Stopped part-way: " : ""}${plural(res.assessed, "item")} assessed` +
      (res.unmapped > 0 ? `, ${res.unmapped} skipped (no section mapped)` : "") +
      "." +
      (res.stubbed ? " (stub mode)" : "") +
      (res.limit ? ` ${res.limit}` : ""),
    href,
  };
}
