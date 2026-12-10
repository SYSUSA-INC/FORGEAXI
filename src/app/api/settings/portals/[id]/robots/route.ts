import { NextResponse } from "next/server";
import { z } from "zod";
import { recheckPortalRobotsAction } from "@/app/(app)/settings/portals/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 — a portal's "Check again": its site's
 * robots.txt read again, as a plain request (a site can be slow). Same
 * gated function (company admins, the organization from the session).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const id = z.string().uuid().safeParse(params.id);
  if (!id.success) return NextResponse.json({ ok: false, error: "That portal was not found." }, { status: 404 });
  return plainAnswer(() => recheckPortalRobotsAction({ portalId: id.data }));
}
