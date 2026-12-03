import { type NextRequest } from "next/server";
import { autoDraftProgressAction } from "@/app/(app)/proposals/[id]/sections/ai/auto-draft-actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — "Draft N sections": how the run stands, asked
 * every few seconds by the dialog. A plain request, not a server action,
 * so the poll never holds a click on a link. Same gated function as
 * before: sign-in, the proposal's organization check, and keeping a
 * queued run moving.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  return plainAnswer(() => autoDraftProgressAction(params.id));
}
