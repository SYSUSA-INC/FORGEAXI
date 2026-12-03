import { generateLossNarrativeAction } from "@/app/(app)/intelligence/losses/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — "Explain patterns" on Intelligence → Losses. The
 * narrative is shown in place and not kept (owner, 2026-12-03: "Free the
 * page"), so it is a plain request, not a server action or a job: the
 * page is not held while the AI writes. Same gated function as before:
 * sign-in, the organization from the session, the plan switch, the AI
 * limits and the audit entry.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  return plainAnswer(() => generateLossNarrativeAction());
}
