import { type NextRequest } from "next/server";
import { runComplianceAutoMapAction } from "@/app/(app)/proposals/[id]/compliance/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 3d — the compliance matrix's "Auto-map N unmapped".
 * Its suggestions are shown in place and kept only when the person
 * applies them, so it is a plain request (design §5 group 2), not a
 * server action or a job: the page is not held while the AI maps. Same
 * gated function as before: sign-in, the proposal's organization, the
 * plan, the AI limits, the 5-an-hour limit and the audit entry.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  return plainAnswer(() => runComplianceAutoMapAction(params.id));
}
