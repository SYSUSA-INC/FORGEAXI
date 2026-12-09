import { runExtractionEvalAction } from "@/app/(app)/admin/gold-set/actions";
import { plainAnswer } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5c — the gold set's "Run accuracy check" (design §5,
 * "Settings and admin"). A plain request, not a server action, so the
 * page is not held while one step (up to two minutes) scores documents.
 * The page asks again until the run is done; the run row keeps its
 * progress, so a closed page resumes with "Continue run". Same gated
 * function as before: platform admins only, metered to the admin's own
 * organisation, start and finish audited as before.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { model?: unknown } | null;
  const model = typeof body?.model === "string" ? body.model : undefined;
  return plainAnswer(() => runExtractionEvalAction(model));
}
