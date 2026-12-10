import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readSamDescriptionsAction } from "@/app/(app)/opportunities/import/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 4b — the SAM.gov import's "Check 10 more": up to 10
 * SAM.gov description reads, shown in place and not kept. A plain
 * request, so the page is not held while SAM.gov answers. Same gated
 * function as before; it still reads at most 10 and builds the links
 * from validated notice ids.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ noticeIds: z.array(z.string().max(100)).max(10) });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => readSamDescriptionsAction(body.data.noticeIds));
}
