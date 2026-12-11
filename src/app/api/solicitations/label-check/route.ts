import { type NextRequest } from "next/server";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";
import { checkFileLabelWithAi } from "@/lib/file-label-ai";

/**
 * BL-STAB-3c — the AI check of one file label the rules left unsure, on
 * New Solicitation's review. A plain request, not a server action: the
 * page is not held while the AI reads (BL-STAB-15). Signed in, scoped to
 * the person's organization and their own stored upload; free of the
 * monthly AI request count (decision 19).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = (await req.json().catch(() => null)) as { uploadId?: unknown } | null;
  const uploadId = typeof body?.uploadId === "string" ? body.uploadId : "";
  return plainAnswer(() => checkFileLabelWithAi({ organizationId: tenant.ctx.organizationId, userId: tenant.ctx.user.id, uploadId }));
}
