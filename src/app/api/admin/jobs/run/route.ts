import { runJobsNowAction } from "@/app/(app)/admin/jobs/actions";
import { plainAnswer } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5c — Admin → Jobs "Run due jobs now" (design §5,
 * "Settings and admin"). A plain request, not a server action, so the
 * page is not held while up to five due jobs run. It stays a request
 * rather than a background job: it works across every company's queue,
 * so there is no one company to own a job, and the person who clicks it
 * wants the summary on the spot. Same gated function as before:
 * platform admins only, one cron tick, staff-audited.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  return plainAnswer(() => runJobsNowAction());
}
