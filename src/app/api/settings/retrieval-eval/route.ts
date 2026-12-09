import { runRetrievalEvalAction } from "@/app/(app)/settings/ai-engine/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5a — AI Engine's retrieval check ("Brain retrieval vs.
 * won proposals"), design §5 group 2. A plain request, not a server
 * action, so the page is not held while up to 20 searches run. Same
 * gated function as before: sign-in, the organization from the session,
 * org admins only, the run recorded as before.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  return plainAnswer(() => runRetrievalEvalAction());
}
