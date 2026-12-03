import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AI_JOB_KINDS } from "@/lib/ai-jobs-policy";
import { listMyAiJobs, loadResourceJob, markAiJobsSeen } from "@/lib/ai-jobs";
import { requireApiTenant } from "@/lib/api-tenant";

/**
 * BL-STAB-15 — the status of AI work running in the background. A plain
 * request, never a server action: Next.js holds a click on a link while
 * a server action runs, so a status check made with one would hold the
 * page on every poll.
 *
 *   GET  ?kind=…&resourceId=…  the newest job of that kind on the record
 *   GET                        this person's open and unseen jobs (the ribbon)
 *   POST { seen: [ids] }       the ribbon was dismissed or followed
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({ kind: z.enum(AI_JOB_KINDS), resourceId: z.string().uuid() });

export async function GET(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const { user, organizationId } = tenant.ctx;
  const params = req.nextUrl.searchParams;
  if (params.has("kind") || params.has("resourceId")) {
    const q = querySchema.safeParse({ kind: params.get("kind"), resourceId: params.get("resourceId") });
    if (!q.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    const job = await loadResourceJob({ organizationId, userId: user.id, kind: q.data.kind, resourceId: q.data.resourceId });
    return NextResponse.json({ ok: true, job }, { headers: { "Cache-Control": "no-store" } });
  }
  const jobs = await listMyAiJobs({ organizationId, userId: user.id });
  return NextResponse.json({ ok: true, jobs }, { headers: { "Cache-Control": "no-store" } });
}

const seenSchema = z.object({ seen: z.array(z.string().uuid()).max(20) });

export async function POST(req: NextRequest) {
  const tenant = await requireApiTenant();
  if (!tenant.ok) return tenant.response;
  const { user, organizationId } = tenant.ctx;
  const body = seenSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  const marked = await markAiJobsSeen({ organizationId, userId: user.id, ids: body.data.seen });
  return NextResponse.json({ ok: true, marked });
}
