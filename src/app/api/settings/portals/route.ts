import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createPortalAction } from "@/app/(app)/settings/portals/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — Settings → Portals' "Save portal". It
 * reads the site's robots.txt before saving, so it is a plain request, not
 * a server action: the page is not held while the site answers. Same
 * gated function (company admins, the organization from the session).
 * The password is in the body once, over https, and is never echoed.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  signInUrl: z.string().max(600),
  kind: z.string().max(20),
  name: z.string().max(200).optional(),
  username: z.string().max(400),
  password: z.string().max(1000),
  confirmed: z.boolean(),
});

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => createPortalAction(body.data));
}
