import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { searchSamGovCompaniesAction } from "@/app/(app)/companies/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5a — Company Search's "Search SAM.gov". The firms are
 * shown in place and nothing is kept until one is imported, so it is a
 * plain request, not a server action: the page is not held while
 * SAM.gov answers. Same gated function as before (sign-in, the
 * organization from the session, the company's SAM.gov key).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const field = z.string().max(200).optional();
const bodySchema = z.object({ name: field, uei: field, cage: field, naics: field, state: field });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => searchSamGovCompaniesAction(body.data));
}
