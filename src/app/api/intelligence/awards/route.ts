import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { searchAwardsIntelAction } from "@/app/(app)/intelligence/awards/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 4b — Intelligence → Awards "Search". The awards are
 * shown in place and not kept, so it is a plain request, not a server
 * action: the page is not held while USAspending answers. Same gated
 * function as before (sign-in, the organization from the session, the
 * preview switch, at most 100 awards).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const list = z.array(z.string().max(200)).max(100);
const day = z.string().max(10);
const bodySchema = z.object({
  naicsCodes: list.optional(),
  awardingAgencyName: z.string().max(300).optional(),
  awardingSubAgencyName: z.string().max(300).optional(),
  keyword: z.string().max(500).optional(),
  awardTypeCodes: list.optional(),
  setAsideCodes: list.optional(),
  endDateBefore: day.nullable().optional(),
  endDateAfter: day.nullable().optional(),
  timePeriodStart: day.optional(),
  timePeriodEnd: day.optional(),
  page: z.number().int().min(1).max(1000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  sort: z.string().max(100).optional(),
  order: z.enum(["asc", "desc"]).optional(),
});

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => searchAwardsIntelAction(body.data));
}
