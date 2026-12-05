import { NextResponse, type NextRequest } from "next/server";
import { materializeNotificationBatches } from "@/lib/notification-cron";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * BL-13 Phase D — Vercel Cron handler for batched-frequency
 * notification materialization.
 *
 * Wired in vercel.json:
 *   { "path": "/api/cron/notification-batches", "schedule": "0 4 * * *" }
 *
 * Fires at 04:00 UTC daily — offset from the audit-log prune (03:30 UTC)
 * and the cert refresh (03:00 UTC on the 1st) so they don't overlap.
 *
 * Auth: same Bearer ${CRON_SECRET} pattern as the other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[notification-batches-cron]");
  if (denied) return denied;

  try {
    const result = await materializeNotificationBatches();
    log.info("[notification-batches-cron]", "materialization complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[notification-batches-cron]", "cron run failed", {
      error: message,
    });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
