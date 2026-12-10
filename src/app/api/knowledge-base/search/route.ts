import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { semanticSearchAction } from "@/app/(app)/knowledge-base/import/embed-actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 5a — the knowledge base's semantic search. The hits
 * are shown in place and not kept, so it is a plain request, not a
 * server action: the page is not held while the query is embedded and
 * searched. Same gated function as before (sign-in, the organization
 * from the session, the embedding metered as before).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({ query: z.string().max(2000), limit: z.number().int().min(1).max(50).optional() });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => semanticSearchAction(body.data.query, { limit: body.data.limit }));
}
