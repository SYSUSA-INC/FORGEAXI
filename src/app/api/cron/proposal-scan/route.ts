import { NextResponse, type NextRequest } from "next/server";
import { runStaleProposalScans } from "@/lib/proposal-scan-cron";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-FB-SCAN-CONTINUOUS — Vercel Cron handler for background proposal
 * health scans.
 *
 * Wired in vercel.json:
 *   { "path": "/api/cron/proposal-scan", "schedule": "every-5-minutes" }
 *
 * Fires every 15 minutes (five until 2026-11). Finds proposals that have been dirty for ≥ 5
 * minutes (generous window avoids racing with the 65s client-side
 * debounce) and runs up to 5 scans per invocation. Oldest-dirty-first
 * so no proposal is perpetually starved when the batch cap is hit.
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[proposal-scan-cron]");
  if (denied) return denied;

  try {
    const result = await runStaleProposalScans(5);
    log.info("[proposal-scan-cron]", "batch complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[proposal-scan-cron]", "cron run failed", { error: message });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
