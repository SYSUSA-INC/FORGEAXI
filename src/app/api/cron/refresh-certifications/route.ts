import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { runCertRefresh } from "@/lib/cert-refresh";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel's free-tier function timeout is 60s. Pro is 300s. The
// refresh job is paginated to fit in 60s; bump this only if the
// project moves to Pro and we need to lift CRON_PAGES_PER_CERT.
export const maxDuration = 60;

/**
 * Vercel Cron handler.
 *
 * Wired up in vercel.json:
 *   { "path": "/api/cron/refresh-certifications", "schedule": "0 3 1 * *" }
 *
 * That fires the route at 03:00 UTC on the first of each month. The
 * route does two things:
 *   1. Refresh — for every CERT_SPEC with verified: true, pull the
 *      first N pages from SAM.gov and upsert into cert_firm. Catches
 *      new firms and updates lapsed certifications.
 *   2. Prune — delete any cert_firm rows where status='graduated' and
 *      cert_exit_date is older than the configured retention window
 *      (default 36 months, configurable via /admin/sba-8a).
 *
 * Auth: Vercel Cron always sends `Authorization: Bearer <CRON_SECRET>`
 * where CRON_SECRET is an env var we set on the Vercel project. We
 * reject any call that doesn't carry it. Manual `curl` calls from
 * outside Vercel won't fire the job.
 *
 * Set CRON_SECRET to a long random value in Vercel → Settings →
 * Environment Variables (Production scope). Save and redeploy.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[cert-cron]");
  if (denied) return denied;

  try {
    const result = await runCertRefresh();
    revalidatePath("/admin/sba-8a");
    revalidatePath("/intelligence/firms");
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[cert-cron]", "cron run failed", { error: message });
    return NextResponse.json(
      { ok: false, error: "Cron run failed; see logs." },
      { status: 500 },
    );
  }
}
