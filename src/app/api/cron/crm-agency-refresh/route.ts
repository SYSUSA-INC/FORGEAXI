import { NextResponse, type NextRequest } from "next/server";
import { refreshWatchedAgencies } from "@/lib/crm-history";
import { log } from "@/lib/log";
import { verifyCronAuth } from "@/lib/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * BL-FB-X-CRM Slice 4 — Vercel Cron handler, 04:45 UTC daily (vercel.json).
 * Refreshes the USAspending procurement history of the agencies teams
 * have contacts at, so Customer contacts opens warm. At most
 * AGENCY_REFRESH_PER_RUN agencies a night across all tenants; skipped
 * while AWARDS_INTEL_ENABLED is off.
 *
 * Auth: Bearer ${CRON_SECRET} — same pattern as all other cron routes.
 */
export async function GET(req: NextRequest) {
  const denied = verifyCronAuth(req, "[crm-agency-refresh-cron]");
  if (denied) return denied;
  try {
    const result = await refreshWatchedAgencies();
    log.info("[crm-agency-refresh-cron]", "run complete", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("[crm-agency-refresh-cron]", "cron run failed", { error: message });
    return NextResponse.json({ ok: false, error: "Cron run failed; see logs." }, { status: 500 });
  }
}
