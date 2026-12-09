import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { searchUsaspendingAction } from "@/app/(app)/knowledge-base/usaspending/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 4b — Knowledge base → USAspending "Search" (and the
 * search it runs on opening, by the company's name). The awards are
 * shown in place and nothing is kept until the person imports some,
 * so it is a plain request, not a server action: the page is not held
 * while USAspending answers. Same gated function as before, with its
 * read audit (`knowledge.usaspending.search`).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  recipientName: z.string().max(300).optional(),
  includeIdv: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => searchUsaspendingAction(body.data));
}
