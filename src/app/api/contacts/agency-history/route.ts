import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { agencyHistoryAction } from "@/app/(app)/contacts/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5a — a contact's or agency's "Load awards" / "Refresh":
 * what the agency buys, from USAspending (kept a day as before). A
 * plain request, not a server action, so the page is not held while
 * USAspending answers. Same gated function as before (sign-in, the
 * organization from the session, the preview switch, the read audit).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ agency: z.string().max(300), force: z.boolean().optional() });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => agencyHistoryAction(body.data.agency, body.data.force === true));
}
