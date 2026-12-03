import { type NextRequest } from "next/server";
import { ratePartnersAction } from "@/app/(app)/opportunities/[id]/partners/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — "Rate the N partners" on the partner comparison.
 * The rating is shown in place and not kept (owner, 2026-12-03: "Free
 * the page"), so it is a plain request, not a server action or a job:
 * the page is not held while the AI rates. Same gated function as
 * before: sign-in, the opportunity's organization, the AI limits and
 * the audit entry.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  return plainAnswer(() => ratePartnersAction({ opportunityId: params.id }));
}
