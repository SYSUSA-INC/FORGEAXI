import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseEbuyTextAction } from "@/app/(app)/opportunities/import/ebuy/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 4b — eBuy "Extract with AI". The fields are shown in
 * place for the person to check and nothing is kept until they create
 * the opportunity, so it is a plain request, not a server action: the
 * page is not held while the AI reads. Same gated function as before
 * (sign-in, the organization from the session, the length check, the
 * AI limits).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ text: z.string().max(1_000_000) });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => parseEbuyTextAction(body.data.text));
}
