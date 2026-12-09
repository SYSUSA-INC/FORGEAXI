import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { proposeOnboardingAction } from "@/app/(app)/getting-started-actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5a — Getting started's "Propose a starting setup".
 * The proposal is shown in place and kept only when the admin saves it,
 * so it is a plain request, not a server action: the page is not held
 * while the AI writes. Same gated function as before (org admins only,
 * the AI limits).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ sbaDescriptions: z.array(z.string().max(500)).max(10).optional() });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => proposeOnboardingAction(body.data));
}
