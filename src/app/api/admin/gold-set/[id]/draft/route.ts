import { draftGoldAnnotationsAction } from "@/app/(app)/admin/gold-set/actions";
import { plainAnswer } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5c — the gold set's "Draft annotations with AI"
 * (design §5, "Settings and admin"). A plain request, not a server
 * action, so the page is not held while one step (up to two minutes)
 * reads the document. The page asks again until the whole text is read;
 * each step keeps its progress, so a closed page resumes with Continue.
 * Same gated function as before: platform admins only, metered to the
 * admin's own organisation, the step audited as before.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  return plainAnswer(() => draftGoldAnnotationsAction(params.id));
}
