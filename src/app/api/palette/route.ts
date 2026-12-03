import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { askBrainAction, paletteSearchAction } from "@/app/(app)/palette/actions";
import { plainAnswer, requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 part 2c — the ⌘K palette's server side as plain requests,
 * not server actions, so a link clicked while a search or a question is
 * on its way opens at once.
 *
 *   GET  ?q=…            records of the workspace matching the text
 *   POST { question }    "Ask the Brain": an answer with its sources
 *
 * Both run the same gated functions the actions ran (organization from
 * the session, the per-organization question limit, the audit entry).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  return plainAnswer(() => paletteSearchAction(q));
}

const askSchema = z.object({ question: z.string().max(5000) });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const body = askSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  return plainAnswer(() => askBrainAction(body.data.question));
}
