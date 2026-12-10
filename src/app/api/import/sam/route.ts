import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { loadSamGovOpportunitiesAction } from "@/app/(app)/opportunities/import/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 4b — the SAM.gov import's "Search". The notices are
 * shown in place and nothing is kept until the person imports some, so
 * it is a plain request, not a server action: the page is not held
 * while SAM.gov answers (one request per NAICS code, up to 10). Same
 * gated function as before: sign-in, the organization from the
 * session, the company's SAM.gov key.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const codes = z.array(z.string().max(40)).max(100);
const bodySchema = z.object({
  naicsCodes: codes.optional(),
  keyword: z.string().max(500).optional(),
  postedDaysBack: z.number().int().min(1).max(366).optional(),
  gsaOnly: z.boolean().optional(),
  vehicleIds: codes.optional(),
  noticeTypes: codes.optional(),
});

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => loadSamGovOpportunitiesAction(body.data));
}
