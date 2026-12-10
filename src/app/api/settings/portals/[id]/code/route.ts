import { NextResponse } from "next/server";
import { z } from "zod";
import { enterPortalCodeAction } from "@/app/(app)/settings/portals/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-SCOUT-PORTAL-LOGIN part 3b — Enter code on Settings → Portals, as a
 * plain request: typing the code waits on the portal's page (up to 90
 * seconds), so it is not a server action. Admins only (the action's gate).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodySchema = z.object({ code: z.string().max(40) });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const id = z.string().uuid().safeParse(params.id);
  if (!id.success) return NextResponse.json({ ok: false, error: "That portal was not found." }, { status: 404 });
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Type the code as the portal sent it." }, { status: 400 });
  return plainAnswer(() => enterPortalCodeAction({ portalId: id.data, code: body.data.code }));
}
